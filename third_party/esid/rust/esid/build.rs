fn main() {
    cc::Build::new()
        .file("../../sqlite_esid/src/esid.c")
        .include("../../sqlite_esid/src")
        .compile("esid");
}
