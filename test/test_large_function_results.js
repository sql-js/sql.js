// User-defined functions can return strings, and throw errors, that are larger
// than the WebAssembly stack (5 MB).
exports.test = function (sql, assert) {
    var db = new sql.Database();
    var size = 6 * 1024 * 1024;

    db.create_function("repeat_x", function (n) { return "x".repeat(n); });
    db.create_function("fail_with", function (n) {
        throw new Error("x".repeat(n));
    });
    db.create_aggregate("concat_all", {
        init: function () { return ""; },
        step: function (state, value) { return state + value; }
    });

    assert.deepEqual(
        db.exec("SELECT length(repeat_x(?))", [size])[0].values,
        [[size]],
        "a function returns a string larger than the stack"
    );
    assert.deepEqual(
        db.exec("SELECT length(concat_all(repeat_x(?)))", [size])[0].values,
        [[size]],
        "an aggregate returns a string larger than the stack"
    );

    var error = null;
    try {
        db.exec("SELECT fail_with(?)", [size]);
    } catch (e) {
        error = e;
    }
    assert.strictEqual(error && error.code, "SQLITE_ERROR");
    assert.strictEqual(error.message.length, size, "message is complete");

    var thrown = new Error();
    db.create_function("fail_oddly", function () { throw thrown; });
    [undefined, null, 42, Object.create(null)].forEach(function (message) {
        thrown.message = message;
        assert.throws(function () {
            db.run("SELECT fail_oddly()");
        }, function (e) { return e.code === "SQLITE_ERROR"; });
    });
    db.run("BEGIN; COMMIT");

    assert.deepEqual(
        db.exec("SELECT repeat_x(3), repeat_x(0)")[0].values,
        [["xxx", ""]],
        "the database is still usable"
    );
    db.close();
};

if (module == require.main) {
    const target_file = process.argv[2];
    const sql_loader = require("./load_sql_lib");
    sql_loader(target_file).then((sql) => {
        require("test").run({
            "test large function results": function (assert) {
                exports.test(sql, assert);
            }
        });
    }).catch((e) => {
        console.error(e);
        process.exitCode = 1;
    });
}
