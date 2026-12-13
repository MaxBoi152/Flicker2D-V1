use flicker2d as engine;
mod demo;
use std::{env, fs, hint::black_box, io, path::Path, time::Instant};
const START: &str = r#"#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]
pub mod engine;
mod demo;
fn main() {
    engine::run("Breakout | Space: serve | A/D: move | R: reset", demo::Breakout::default());
}
"#;
fn create(name: &str) -> io::Result<()> {
    if !name.starts_with(|c: char| c.is_ascii_alphabetic())
        || !name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "Use a simple project name starting with a letter",
        ));
    }
    let root = Path::new(name);
    fs::create_dir(root)?;
    let src = root.join("src");
    fs::create_dir(&src)?;
    let manifest = include_str!("../Cargo.toml");
    let (_, deps) = manifest.split_once("[dependencies]").unwrap();
    fs::write(root.join("Cargo.toml"),format!("[package]\nname = \"{name}\"\nversion = \"0.1.0\"\nedition = \"2021\"\n\n[dependencies]{deps}"))?;
    // Project names were restricted above to batch-safe ASCII characters.
    let batch = include_str!("../build.bat")
        .replace("GAME_BIN=flicker2d", &format!("GAME_BIN={name}"))
        .replace("LINK_NAME=Flicker2D Demo", &format!("LINK_NAME={name}"))
        .replace("GAME_ARGS=demo", "GAME_ARGS=")
        .replace("LOCK_FLAG=--locked", "LOCK_FLAG=")
        .replace("\r\n", "\n")
        .replace('\n', "\r\n");
    fs::write(root.join("build.bat"), batch)?;
    fs::write(root.join(".gitignore"), "/target/\n")?;
    fs::write(root.join("ENGINE-LICENSE"), include_str!("../LICENSE"))?;
    fs::write(src.join("main.rs"), START)?;
    fs::write(src.join("engine.rs"), include_str!("lib.rs"))?;
    fs::write(src.join("world.rs"), include_str!("world.rs"))?;
    fs::write(src.join("demo.rs"), include_str!("demo.rs"))?;
    println!(
        "Created {name}. Edit src/demo.rs to make it yours.\ncd {name} && cargo run --release\nWindows desktop shortcut: run .\\build.bat in the game folder."
    );
    Ok(())
}
fn bench() {
    let mut c = engine::Canvas::default();
    let start = Instant::now();
    for _ in 0..2000 {
        c.clear();
        for i in 0..4096 {
            c.rect(
                engine::Rect::new((i % 80) as f32 * 8., (i / 80) as f32 * 6., 6., 4.),
                0xff9955,
            )
        }
        black_box(&c);
    }
    println!("CPU geometry only: {} rectangles per batch, {:.2} µs/batch (2000 iterations; excludes GPU and presentation)",c.count(),start.elapsed().as_secs_f64()*500.);
}
fn main() -> io::Result<()> {
    let args: Vec<_> = env::args().skip(1).collect();
    match args.as_slice() {
        [cmd] if cmd == "demo" => engine::run(
            "Breakout | Space: serve | A/D: move | R: reset",
            demo::Breakout::default(),
        ),
        [cmd] if cmd == "bench" => bench(),
        [cmd, name] if cmd == "new" => create(name)?,
        [] => println!("Flicker2D | flicker2d demo | flicker2d new NAME | flicker2d bench"),
        [cmd] if cmd == "--help" => println!("flicker2d demo | new NAME | bench"),
        _ => {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "Try flicker2d --help",
            ))
        }
    }
    Ok(())
}
