import sqlite3
import os
import glob
import sys

def load(conn: sqlite3.Connection):
    """
    Loads the esid extension into the given sqlite3 connection.
    """
    # Find the extension file
    # It might be in the package directory or in a build directory depending on how it was installed.
    # When installed via pip, it usually ends up in the site-packages/sqlite_esid directory
    # with a name like esid.cpython-39-darwin.so
    
    package_dir = os.path.dirname(__file__)
    
    # Look for shared object files
    extensions = glob.glob(os.path.join(package_dir, "esid*"))
    
    if not extensions:
        raise RuntimeError(f"Could not find compiled esid extension in {package_dir}")
    
    # Pick the first one that looks like a shared library
    ext_path = extensions[0]
    
    conn.enable_load_extension(True)
    conn.load_extension(ext_path)
