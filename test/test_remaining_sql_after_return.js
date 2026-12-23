// getRemainingSQL must not read the SQL string after it was freed.
exports.test = function (sql, assert) {
    var db = new sql.Database();
    var first = "SELECT 1;";
    var rest = " SELECT '" + "x".repeat(1000) + "'; SELECT 3";

    var it = db.iterateStatements(first + rest);
    // eslint-disable-next-line no-unused-vars, no-unreachable-loop
    for (var stmt of it) break;
    // Reuse the memory of the SQL string
    db.prepare("SELECT ?", ["y".repeat(1000)]).free();
    db.exec("SELECT '" + "z".repeat(990) + "'");
    assert.strictEqual(it.getRemainingSQL(), rest, "after an early exit");
    it.return();
    assert.strictEqual(it.getRemainingSQL(), rest, "after a second return");

    it = db.iterateStatements(first);
    // eslint-disable-next-line no-empty, no-unused-vars
    for (stmt of it) { }
    db.exec("SELECT 'zzzzzzzzzzzzzzzzzzzz'");
    assert.strictEqual(it.getRemainingSQL(), "", "after the last statement");
    db.close();
};

if (module == require.main) {
    const target_file = process.argv[2];
    const sql_loader = require("./load_sql_lib");
    sql_loader(target_file).then((sql) => {
        require("test").run({
            "test remaining SQL after return": function (assert) {
                exports.test(sql, assert);
            }
        });
    }).catch((e) => {
        console.error(e);
        process.exitCode = 1;
    });
}
