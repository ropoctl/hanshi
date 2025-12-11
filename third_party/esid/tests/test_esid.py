try:
    import pysqlite3 as sqlite3
except ImportError:
    import sqlite3
import unittest
import os
import time
import sqlite_esid

class TestESID(unittest.TestCase):
    def setUp(self):
        self.conn = sqlite3.connect(":memory:")
        sqlite_esid.load(self.conn)

    def test_basic_generation(self):
        self.conn.execute("CREATE TABLE items (id INT PRIMARY KEY DEFAULT (esid()), name TEXT)")
        self.conn.execute("INSERT INTO items (name) VALUES ('a')")
        self.conn.execute("INSERT INTO items (name) VALUES ('b')")
        
        rows = self.conn.execute("SELECT id, name FROM items").fetchall()
        self.assertEqual(len(rows), 2)
        self.assertIsInstance(rows[0][0], int)
        self.assertIsInstance(rows[1][0], int)
        self.assertNotEqual(rows[0][0], rows[1][0])
        self.assertTrue(rows[0][0] < rows[1][0])

    def test_uniqueness(self):
        self.conn.execute("CREATE TABLE unique_test (id INT PRIMARY KEY DEFAULT (esid()))")
        # Insert 1000 rows
        self.conn.executemany("INSERT INTO unique_test DEFAULT VALUES", [() for _ in range(1000)])
        
        count = self.conn.execute("SELECT COUNT(DISTINCT id) FROM unique_test").fetchone()[0]
        self.assertEqual(count, 1000)

    def test_custom_epoch(self):
        # New connection for custom epoch test
        conn = sqlite3.connect(":memory:")
        
        # Create config table BEFORE loading extension (or before first call)
        # Actually, the extension lazy loads on first call, so we can create table now.
        conn.execute("CREATE TABLE _esid_config (key TEXT PRIMARY KEY, value INTEGER)")
        # Set epoch to 1000ms ago
        recent_epoch = int(time.time() * 1000) - 100000
        conn.execute("INSERT INTO _esid_config (key, value) VALUES (?, ?)", ('epoch', recent_epoch))
        
        sqlite_esid.load(conn)
        
        # Generate an ID
        id_val = conn.execute("SELECT esid()").fetchone()[0]
        
        # Extract timestamp (top 41 bits)
        timestamp = id_val >> 22
        
        # It should be roughly 100000 + small delta
        self.assertTrue(timestamp >= 100000)
        self.assertTrue(timestamp < 100000 + 60000) # Allow some buffer

if __name__ == '__main__':
    unittest.main()
