// A BigInt returned by a user-defined function is a 64-bit INTEGER.
exports.test = function (sql, assert) {
    var db = new sql.Database();
    var max = BigInt("9223372036854775807");
    var min = BigInt("-9223372036854775808");
    var values = [
        BigInt(0), BigInt(1), BigInt(-1), BigInt("4294967295"),
        BigInt("-4294967296"), BigInt("9007199254740993"), max, min
    ];

    var current;
    db.create_function("current", function () { return current; });
    db.create_aggregate("big_sum", {
        init: function () { return BigInt(0); },
        step: function (state, value) { return state + BigInt(value); }
    });

    values.forEach(function (value) {
        current = value;
        var res = db.exec(
            "SELECT current(), typeof(current())", [], { useBigInt: true }
        );
        assert.deepEqual(res[0].values, [[value, "integer"]]);
    });

    assert.deepEqual(
        db.exec(
            "SELECT big_sum(v) FROM (SELECT '9007199254740992' AS v"
            + " UNION ALL SELECT '1')", [], { useBigInt: true }
        )[0].values,
        [[BigInt("9007199254740993")]],
        "aggregates can return a BigInt"
    );

    [max + BigInt(1), min - BigInt(1)].forEach(function (value) {
        current = value;
        assert.throws(
            function () { db.exec("SELECT current()"); },
            /BigInt value is out of range for a 64-bit integer/
        );
    });
    db.close();
};

if (module == require.main) {
    const target_file = process.argv[2];
    const sql_loader = require("./load_sql_lib");
    sql_loader(target_file).then((sql) => {
        require("test").run({
            "test BigInt function results": function (assert) {
                exports.test(sql, assert);
            }
        });
    }).catch((e) => {
        console.error(e);
        process.exitCode = 1;
    });
}
