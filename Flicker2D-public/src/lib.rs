//! Flicker2D — fixed-step arcade games on a 640 × 360 virtual canvas.
use miniquad as mq;
pub use mq::KeyCode as Key;
use std::time::Instant;

#[path = "world.rs"]
pub mod world;

pub const WIDTH: f32 = 640.;
pub const HEIGHT: f32 = 360.;
pub const DT: f32 = 1. / 120.;
const BATCH: usize = 4096;

#[derive(Debug, Clone, Copy)]
pub struct Rect {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}
impl Rect {
    pub const fn new(x: f32, y: f32, w: f32, h: f32) -> Self {
        Self { x, y, w, h }
    }
    /// Positive-area overlap only; edges touching is not a collision.
    pub fn overlaps(self, b: Self) -> bool {
        self.w > 0.
            && self.h > 0.
            && b.w > 0.
            && b.h > 0.
            && self.x < b.x + b.w
            && self.x + self.w > b.x
            && self.y < b.y + b.h
            && self.y + self.h > b.y
    }
}

#[derive(Default)]
pub struct Input {
    held: Vec<Key>,
    pressed: Vec<Key>,
}
impl Input {
    pub fn down(&self, k: Key) -> bool {
        self.held.contains(&k)
    }
    pub fn pressed(&self, k: Key) -> bool {
        self.pressed.contains(&k)
    }
    fn press(&mut self, k: Key) {
        if !self.down(k) {
            self.held.push(k);
            self.pressed.push(k)
        }
    }
    fn release(&mut self, k: Key) {
        self.held.retain(|key| *key != k)
    }
}
pub trait Game: 'static {
    fn update(&mut self, input: &Input, dt: f32);
    fn draw(&self, canvas: &mut Canvas);
}

#[repr(C)]
#[derive(Clone, Copy)]
struct Vertex {
    pos: [f32; 2],
    color: [f32; 3],
}
/// Opaque rectangles are drawn in submission order, in batches of 4096.
pub struct Canvas {
    vertices: Vec<Vertex>,
}
impl Default for Canvas {
    fn default() -> Self {
        Self {
            vertices: Vec::with_capacity(BATCH * 4),
        }
    }
}
impl Canvas {
    pub fn clear(&mut self) {
        self.vertices.clear()
    }
    /// Top-left origin. Color is 0xRRGGBB.
    pub fn rect(&mut self, r: Rect, rgb: u32) {
        if r.w <= 0.
            || r.h <= 0.
            || r.x >= WIDTH
            || r.y >= HEIGHT
            || r.x + r.w <= 0.
            || r.y + r.h <= 0.
        {
            return;
        }
        let color = [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255].map(|v| v as f32 / 255.);
        let (x, y) = (r.x * (2. / WIDTH) - 1., 1. - r.y * (2. / HEIGHT));
        let (u, v) = (x + r.w * (2. / WIDTH), y - r.h * (2. / HEIGHT));
        self.vertices
            .extend([[x, y], [u, y], [u, v], [x, v]].map(|pos| Vertex { pos, color }));
    }
    pub fn count(&self) -> usize {
        self.vertices.len() / 4
    }
}
struct Renderer {
    gpu: Box<dyn mq::RenderingBackend>,
    pipe: mq::Pipeline,
    bindings: mq::Bindings,
}
impl Renderer {
    fn new() -> Self {
        use mq::*;
        let mut gpu = window::new_rendering_backend();
        let shader = gpu
            .new_shader(
                ShaderSource::Glsl {
                    vertex: r#"#version 100
 attribute vec2 pos; attribute vec3 tint; varying lowp vec3 rgb;
 void main(){gl_Position=vec4(pos,0.0,1.0);rgb=tint;}"#,
                    fragment: r#"#version 100
 varying lowp vec3 rgb; void main(){gl_FragColor=vec4(rgb,1.0);}"#,
                },
                ShaderMeta {
                    images: vec![],
                    uniforms: UniformBlockLayout { uniforms: vec![] },
                },
            )
            .expect("Flicker shader compilation");
        let pipe = gpu.new_pipeline(
            &[BufferLayout::default()],
            &[
                VertexAttribute::new("pos", VertexFormat::Float2),
                VertexAttribute::new("tint", VertexFormat::Float3),
            ],
            shader,
            PipelineParams::default(),
        );
        let indices: Vec<u16> = (0..BATCH)
            .flat_map(|n| {
                let i = (n * 4) as u16;
                [i, i + 1, i + 2, i, i + 2, i + 3]
            })
            .collect();
        let bindings = Bindings {
            vertex_buffers: vec![gpu.new_buffer(
                BufferType::VertexBuffer,
                BufferUsage::Stream,
                BufferSource::empty::<Vertex>(BATCH * 4),
            )],
            index_buffer: gpu.new_buffer(
                BufferType::IndexBuffer,
                BufferUsage::Immutable,
                BufferSource::slice(&indices),
            ),
            images: vec![],
        };
        Self {
            gpu,
            pipe,
            bindings,
        }
    }
    fn render(&mut self, c: &Canvas) {
        let (w, h) = mq::window::screen_size();
        let s = (w / WIDTH).min(h / HEIGHT);
        let gpu = &mut self.gpu;
        gpu.begin_default_pass(mq::PassAction::clear_color(0.02, 0.03, 0.065, 1.));
        let viewport = (
            ((w - WIDTH * s) * 0.5) as i32,
            ((h - HEIGHT * s) * 0.5) as i32,
            (WIDTH * s) as i32,
            (HEIGHT * s) as i32,
        );
        let (x, y, w, h) = viewport;
        gpu.apply_pipeline(&self.pipe);
        gpu.apply_viewport(x, y, w, h);
        gpu.apply_scissor_rect(x, y, w, h);
        for chunk in c.vertices.chunks(BATCH * 4) {
            gpu.buffer_update(
                self.bindings.vertex_buffers[0],
                mq::BufferSource::slice(chunk),
            );
            gpu.apply_bindings(&self.bindings);
            gpu.draw(0, (chunk.len() / 4 * 6) as i32, 1);
        }
        gpu.end_render_pass();
        gpu.commit_frame();
    }
}
struct App<G> {
    game: G,
    input: Input,
    canvas: Canvas,
    renderer: Renderer,
    last: Instant,
    lag: f64,
}
fn advance(lag: &mut f64, elapsed: f64, input: &mut Input, game: &mut impl Game) {
    const STEP: f64 = 1. / 120.;
    *lag += elapsed.min(8. * STEP);
    while *lag >= STEP {
        game.update(input, DT);
        input.pressed.clear();
        *lag -= STEP;
    }
}
impl<G: Game> mq::EventHandler for App<G> {
    fn update(&mut self) {
        let now = Instant::now();
        advance(
            &mut self.lag,
            (now - self.last).as_secs_f64(),
            &mut self.input,
            &mut self.game,
        );
        self.last = now;
    }
    fn draw(&mut self) {
        self.canvas.clear();
        self.game.draw(&mut self.canvas);
        self.renderer.render(&self.canvas)
    }
    fn key_down_event(&mut self, k: Key, _: mq::KeyMods, repeat: bool) {
        if k == Key::Escape {
            mq::window::quit()
        } else if !repeat {
            self.input.press(k)
        }
    }
    fn key_up_event(&mut self, k: Key, _: mq::KeyMods) {
        self.input.release(k)
    }
    fn window_minimized_event(&mut self) {
        self.input = Input::default()
    }
}
pub fn run(title: &str, game: impl Game) {
    mq::start(
        mq::conf::Conf {
            window_title: title.into(),
            window_width: 960,
            window_height: 540,
            platform: mq::conf::Platform {
                swap_interval: Some(1),
                ..Default::default()
            },
            ..Default::default()
        },
        move || {
            Box::new(App {
                game,
                input: Input::default(),
                canvas: Canvas::default(),
                renderer: Renderer::new(),
                last: Instant::now(),
                lag: 0.,
            })
        },
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn collision_requires_area() {
        let a = Rect::new(0., 0., 10., 10.);
        assert!(a.overlaps(Rect::new(9., 9., 2., 2.)));
        assert!(!a.overlaps(Rect::new(10., 2., 1., 1.)));
        assert!(!a.overlaps(Rect::new(2., 2., 0., 2.)));
    }
    #[test]
    fn culling_and_batch_reuse() {
        let mut c = Canvas::default();
        c.rect(Rect::new(-5., 0., 5., 1.), 0);
        for _ in 0..=BATCH {
            c.rect(Rect::new(-1., 1., 2., 2.), 0xff00ff)
        }
        assert_eq!(c.count(), BATCH + 1);
        assert_eq!(c.vertices.chunks(BATCH * 4).count(), 2);
        let cap = c.vertices.capacity();
        c.clear();
        assert_eq!(c.vertices.capacity(), cap);
        assert_eq!(c.count(), 0);
    }
    #[derive(Default)]
    struct Counter {
        ticks: usize,
        clicks: usize,
    }
    impl Game for Counter {
        fn update(&mut self, i: &Input, _: f32) {
            self.ticks += 1;
            self.clicks += i.pressed(Key::Space) as usize
        }
        fn draw(&self, _: &mut Canvas) {}
    }
    #[test]
    fn tap_survives_until_first_tick() {
        let mut i = Input::default();
        i.press(Key::Space);
        i.release(Key::Space);
        assert!(!i.down(Key::Space));
        let mut g = Counter::default();
        let mut lag = 0.;
        advance(&mut lag, 0.001, &mut i, &mut g);
        assert_eq!(g.ticks, 0);
        advance(&mut lag, 0.017, &mut i, &mut g);
        assert_eq!((g.ticks, g.clicks), (2, 1));
    }
    #[test]
    fn long_stalls_have_bounded_catch_up() {
        let mut g = Counter::default();
        advance(&mut 0., 5., &mut Input::default(), &mut g);
        assert_eq!(g.ticks, 8);
    }
}
