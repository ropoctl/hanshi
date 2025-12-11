use rusqlite::ffi;
use std::os::raw::{c_char, c_int};

extern "C" {
    fn core_esid_init(
        db: *mut ffi::sqlite3,
        pzErrMsg: *mut *mut c_char,
        pApi: *const ffi::sqlite3_api_routines,
    ) -> c_int;
}

/// Registers the esid extension for all future database connections.
pub fn auto_register() {
    unsafe {
        // Cast the function to the type expected by sqlite3_auto_extension
        let init_func: unsafe extern "C" fn(
            *mut ffi::sqlite3,
            *mut *mut c_char,
            *const ffi::sqlite3_api_routines,
        ) -> c_int = core_esid_init;

        ffi::sqlite3_auto_extension(Some(init_func));
    }
}

#[no_mangle]
pub unsafe extern "C" fn sqlite3_esid_init(
    db: *mut ffi::sqlite3,
    pzErrMsg: *mut *mut c_char,
    pApi: *const ffi::sqlite3_api_routines,
) -> c_int {
    core_esid_init(db, pzErrMsg, pApi)
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    #[test]
    fn test_esid_generation() {
        auto_register();

        let conn = Connection::open_in_memory().unwrap();
        
        conn.execute(
            "CREATE TABLE items (id INT PRIMARY KEY DEFAULT (esid()), name TEXT)",
            [],
        ).unwrap();

        conn.execute("INSERT INTO items (name) VALUES (?1)", ["a"]).unwrap();
        conn.execute("INSERT INTO items (name) VALUES (?1)", ["b"]).unwrap();

        let mut stmt = conn.prepare("SELECT id FROM items").unwrap();
        let ids: Vec<i64> = stmt.query_map([], |row| row.get(0)).unwrap()
            .map(|id| id.unwrap())
            .collect();

        assert_eq!(ids.len(), 2);
        assert!(ids[0] > 0);
        assert!(ids[1] > ids[0]);
    }
}
