from setuptools import setup, Extension
import os
import sys

# We want to build a shared library, not a Python C extension.
# However, setuptools is designed for Python extensions.
# We can use the Extension class but we need to ensure the output name is what we expect
# and that we can find it.
# Actually, for SQLite extensions, it's often easier to just compile it as a data file
# or use a custom build command.
# But let's try to use the standard Extension mechanism and just rename/locate the artifact.

module = Extension(
    'sqlite_esid.esid',
    sources=['sqlite_esid/src/esid.c'],
    include_dirs=['sqlite_esid/src'],
    extra_compile_args=['-O3'],
    extra_link_args=['-undefined', 'dynamic_lookup'] if sys.platform == 'darwin' else [],
)

setup(
    name='sqlite_esid',
    version='0.1.0',
    description='SQLite extension for unique 64-bit IDs (Snowflake)',
    packages=['sqlite_esid'],
    ext_modules=[module],
    package_data={'sqlite_esid': ['*.so', '*.dylib', '*.dll']},
)
