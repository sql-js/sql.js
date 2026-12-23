// SQLite refuses to redefine a function while a statement is running. The
// previous definition must then stay usable.
exports.test = function (sql, assert) {
    var db = new sql.Database();
    db.run("CREATE TABLE t (a); INSERT INTO t VALUES (1), (2), (3)");
    db.create_function("f", function (x) { return "old" + x; });
    db.create_aggregate("total_of", {
        step: function (state, x) { return state + x; }
    });

    var stmt = db.prepare("SELECT f(a) FROM t");
    stmt.step();
    assert.deepEqual(stmt.get(), ["old1"]);

    function isBusy(e) { return e.code === "SQLITE_BUSY"; }
    assert.throws(function () {
        db.create_function("f", function (x) { return "new" + x; });
    }, isBusy);
    assert.throws(function () {
        db.create_aggregate("total_of", {
            step: function (state, x) { return x; }
        });
    }, isBusy);
    // Would reuse the function pointers if they had been released
    db.create_function("g", function (x) { return "g" + x; });
    db.create_function("h", function (x) { return "h" + x; });

    stmt.step();
    assert.deepEqual(stmt.get(), ["old2"], "running statement");
    stmt.free();
    assert.deepEqual(
        db.exec("SELECT f(4), g(4), h(4), total_of(a) FROM t")[0].values,
        [["old4", "g4", "h4", 6]],
        "functions keep their definition"
    );

    db.create_function("f", function (x) { return "new" + x; });
    assert.deepEqual(
        db.exec("SELECT f(5)")[0].values, [["new5"]],
        "can be redefined once the statement is done"
    );
    db.close();
};

if (module == require.main) {
    const target_file = process.argv[2];
    const sql_loader = require("./load_sql_lib");
    sql_loader(target_file).then((sql) => {
        require("test").run({
            "test failed function redefinition": function (assert) {
                exports.test(sql, assert);
            }
        });
    }).catch((e) => {
        console.error(e);
        process.exitCode = 1;
    });
}
