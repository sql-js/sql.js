// Queries that fail must not leak SQLite memory.
exports.test = function (sql, assert) {
    var db = new sql.Database();

    function leakedBytes(query) {
        function runAll(times) {
            for (var i = 0; i < times; i += 1) assert.throws(query);
            return Number(sql._sqlite3_memory_used());
        }
        var before = runAll(10);
        return runAll(100) - before;
    }

    assert.strictEqual(leakedBytes(function () {
        db.run("SELECT missing_column");
    }), 0, "run with an SQL error");
    assert.strictEqual(leakedBytes(function () {
        db.prepare("SELECT ?", [1, 2]);
    }), 0, "prepare with too many parameters");
    assert.strictEqual(leakedBytes(function () {
        db.run("SELECT ?", [{}]);
    }), 0, "run with a parameter of an unsupported type");
    db.close();
};

if (module == require.main) {
    const target_file = process.argv[2];
    const sql_loader = require("./load_sql_lib");
    sql_loader(target_file).then((sql) => {
        require("test").run({
            "test leaks on errors": function (assert) {
                exports.test(sql, assert);
            }
        });
    }).catch((e) => {
        console.error(e);
        process.exitCode = 1;
    });
}
