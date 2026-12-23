// Using a closed database must say so (see issue #201), instead of passing
// a null pointer to SQLite.
exports.test = function (sql, assert) {
    var db = new sql.Database();
    db.close();

    var calls = {
        prepare: function () { db.prepare("SELECT 1"); },
        each: function () { db.each("SELECT 1", function () { }); },
        getRowsModified: function () { db.getRowsModified(); },
        create_function: function () {
            db.create_function("f", function (x) { return x; });
        },
        create_aggregate: function () {
            db.create_aggregate("f", { step: function (s, x) { return x; } });
        },
        updateHook: function () { db.updateHook(function () { }); }
    };
    Object.keys(calls).forEach(function (name) {
        assert.throws(calls[name], /^Error: Database closed$/, name);
    });

    // Cleaning up twice is harmless
    db.updateHook(null);
    db.close();
};

if (module == require.main) {
    const target_file = process.argv[2];
    const sql_loader = require("./load_sql_lib");
    sql_loader(target_file).then((sql) => {
        require("test").run({
            "test closed database": function (assert) {
                exports.test(sql, assert);
            }
        });
    }).catch((e) => {
        console.error(e);
        process.exitCode = 1;
    });
}
