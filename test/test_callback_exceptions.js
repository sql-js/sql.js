// Exceptions thrown by callbacks must reach the caller without leaving the
// connection with a statement that never ends.
exports.test = function (sql, assert) {
    function checkUsable(db, message) {
        // These are refused while a statement is in progress
        db.run("BEGIN; INSERT INTO other VALUES (1); COMMIT");
        db.run("VACUUM");
        var copy = new sql.Database(db.export());
        var rows = copy.exec("SELECT a FROM t ORDER BY a")[0].values;
        copy.close();
        assert.deepEqual(rows, [[1], [2]], message);
    }

    var insert = "INSERT INTO t VALUES (1), (2)";
    var ways = {
        run: function (db) { db.run(insert); },
        "run with parameters": function (db) {
            db.run("INSERT INTO t VALUES (?), (?)", [1, 2]);
        },
        exec: function (db) { db.exec(insert); },
        "Statement.run": function (db) {
            var stmt = db.prepare(insert);
            try { stmt.run(); } finally { stmt.free(); }
        }
    };
    Object.keys(ways).forEach(function (way) {
        var db = new sql.Database();
        db.run("CREATE TABLE t (a); CREATE TABLE other (a)");
        var calls = 0;
        db.updateHook(function () {
            calls += 1;
            throw new Error("hook error " + calls);
        });
        assert.throws(function () { ways[way](db); }, /^Error: hook error 1$/);
        assert.strictEqual(calls, 2, "the hook sees every change");
        db.updateHook(null);
        db.exec("SELECT 1"); // The error is thrown only once
        checkUsable(db, "update hook, " + way);
        db.close();
    });

    // The error belongs to the outer call, not to a query made by a callback
    var db = new sql.Database();
    db.run("CREATE TABLE t (a); CREATE TABLE other (a)");
    var hookCalls = 0;
    db.updateHook(function () {
        hookCalls += 1;
        if (hookCalls === 1) throw new Error("first");
        assert.deepEqual(db.exec("SELECT 5")[0].values, [[5]]);
    });
    assert.throws(function () { db.run(insert); }, /^Error: first$/);
    assert.strictEqual(hookCalls, 2);
    db.updateHook(null);
    checkUsable(db, "nested query");

    db.create_function("no_string", function () {
        return Object.create(null);
    });
    assert.throws(function () { db.run("SELECT no_string()"); });
    checkUsable(db, "result without a string form");
    db.close();

    db = new sql.Database();
    db.run("CREATE TABLE t (a); CREATE TABLE other (a);" + insert);
    db.create_aggregate("broken", {
        init: function () { throw new Error("init error"); },
        step: function (state, x) { return x; }
    });
    assert.throws(function () {
        db.run("SELECT broken(a) FROM t");
    }, /^Error: init error$/);
    checkUsable(db, "aggregate init");
    db.close();
};

if (module == require.main) {
    const target_file = process.argv[2];
    const sql_loader = require("./load_sql_lib");
    sql_loader(target_file).then((sql) => {
        require("test").run({
            "test callback exceptions": function (assert) {
                exports.test(sql, assert);
            }
        });
    }).catch((e) => {
        console.error(e);
        process.exitCode = 1;
    });
}
