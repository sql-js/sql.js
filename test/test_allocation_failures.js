// When the memory is exhausted, the API must throw instead of running an empty
// query, binding NULL, or writing at address zero.
exports.test = function (sql, assert) {
    var db = new sql.Database();
    db.run("CREATE TABLE t (a)");
    var size = 1 << 20;
    var text = "x".repeat(size);
    var bytes = new Uint8Array(size).fill(120);
    db.create_function("big_blob", function () { return bytes; });
    var stmt = db.prepare("INSERT INTO t VALUES (?)");

    // Reserve everything but blocks smaller than the values used here.
    // The reserved memory is never written to.
    var reserved = [];
    for (var block = 1 << 29; block >= size / 4; block /= 2) {
        var ptr;
        while ((ptr = sql._malloc(block)) !== 0) reserved.push(ptr);
    }

    function isNoMem(e) { return e.code === "SQLITE_NOMEM"; }
    try {
        assert.throws(function () { stmt.run([text]); }, isNoMem);
        assert.throws(function () { stmt.run([bytes]); }, isNoMem);
        var query = "INSERT INTO t VALUES (1) --" + text;
        assert.throws(function () { db.run(query); }, isNoMem);
        assert.throws(function () { db.exec(query); }, isNoMem);
        assert.throws(function () { db.prepare(query); }, isNoMem);
        assert.throws(function () { db.iterateStatements(query); }, isNoMem);
        assert.throws(function () {
            db.exec("SELECT big_blob()");
        }, /out of memory/);
    } finally {
        reserved.forEach(function (p) { sql._free(p); });
    }

    assert.deepEqual(
        db.exec("SELECT count(*) FROM t")[0].values, [[0]],
        "nothing was inserted"
    );
    stmt.run([text]);
    stmt.run([bytes]);
    stmt.run([new Uint8Array(0)]);
    stmt.run([""]);
    assert.deepEqual(
        db.exec("SELECT typeof(a), length(a) FROM t")[0].values,
        [["text", size], ["blob", size], ["blob", 0], ["text", 0]],
        "the database is still usable"
    );
    stmt.free();
    db.close();
};

if (module == require.main) {
    const target_file = process.argv[2];
    const sql_loader = require("./load_sql_lib");
    sql_loader(target_file).then((sql) => {
        require("test").run({
            "test allocation failures": function (assert) {
                exports.test(sql, assert);
            }
        });
    }).catch((e) => {
        console.error(e);
        process.exitCode = 1;
    });
}
