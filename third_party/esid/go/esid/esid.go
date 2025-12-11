package esid

/*
#cgo CFLAGS: -I../../sqlite_esid/src
#include <stdlib.h>
#include "esid.c"

#undef sqlite3_auto_extension
// Forward declaration of the SQLite API function we need.
// We hope it is available at link time (provided by mattn/go-sqlite3 or libsqlite3).
int sqlite3_auto_extension(void (*xEntryPoint)(void));

void register_esid_extension() {
    sqlite3_auto_extension((void(*)(void))sqlite3_esid_init);
}
*/
import "C"

// AutoRegister registers the esid extension with SQLite.
// This must be called before opening a database connection.
// It relies on sqlite3_auto_extension being available.
func AutoRegister() {
	C.register_esid_extension()
}
