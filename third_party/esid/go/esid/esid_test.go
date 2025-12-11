package esid_test

import (
	"database/sql"
	"testing"

	_ "github.com/mattn/go-sqlite3"
	"github.com/yourname/esid/go/esid"
)

func TestEsid(t *testing.T) {
	esid.AutoRegister()

	db, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatalf("failed to open db: %v", err)
	}
	defer db.Close()

	_, err = db.Exec("CREATE TABLE items (id INT PRIMARY KEY DEFAULT (esid()), name TEXT)")
	if err != nil {
		t.Fatalf("failed to create table: %v", err)
	}

	_, err = db.Exec("INSERT INTO items (name) VALUES ('a')")
	if err != nil {
		t.Fatalf("failed to insert: %v", err)
	}

	var id int64
	err = db.QueryRow("SELECT id FROM items WHERE name='a'").Scan(&id)
	if err != nil {
		t.Fatalf("failed to query id: %v", err)
	}

	if id <= 0 {
		t.Errorf("expected positive id, got %d", id)
	}

	// Test uniqueness
	_, err = db.Exec("INSERT INTO items (name) VALUES ('b')")
	if err != nil {
		t.Fatalf("failed to insert second row: %v", err)
	}
	var id2 int64
	err = db.QueryRow("SELECT id FROM items WHERE name='b'").Scan(&id2)
	if err != nil {
		t.Fatalf("failed to query id2: %v", err)
	}

	if id == id2 {
		t.Errorf("ids should be unique: %d == %d", id, id2)
	}
	if id2 <= id {
		t.Errorf("ids should be increasing: %d <= %d", id2, id)
	}
}
