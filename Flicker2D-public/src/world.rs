use std::collections::VecDeque;

use super::Rect;

/// Deterministic xorshift64 PRNG for procedural worlds, loot, and particles.
#[derive(Clone, Copy, Debug)]
pub struct Rng(u64);

impl Rng {
    pub fn new(seed: u64) -> Self {
        Self(if seed == 0 { 0x9e37_79b9_7f4a_7c15 } else { seed })
    }
    pub fn next_u64(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.0 = x;
        x
    }
    pub fn range(&mut self, max: usize) -> usize {
        if max == 0 {
            0
        } else {
            (self.next_u64() as usize) % max
        }
    }
    pub fn next_f32(&mut self) -> f32 {
        ((self.next_u64() >> 40) as f32) / ((1u32 << 24) as f32)
    }
}

/// 2D camera with smooth target follow, bounds clamping, and screen shake.
#[derive(Clone, Copy, Debug)]
pub struct Camera2D {
    pub x: f32,
    pub y: f32,
    pub view_w: f32,
    pub view_h: f32,
    pub shake: f32,
}

impl Camera2D {
    pub fn new(view_w: f32, view_h: f32) -> Self {
        Self {
            x: 0.,
            y: 0.,
            view_w,
            view_h,
            shake: 0.,
        }
    }
    pub fn follow(&mut self, target_x: f32, target_y: f32, smoothness: f32, dt: f32) {
        let desired_x = target_x - self.view_w * 0.5;
        let desired_y = target_y - self.view_h * 0.5;
        let alpha = (smoothness * dt).clamp(0., 1.);
        self.x += (desired_x - self.x) * alpha;
        self.y += (desired_y - self.y) * alpha;
        self.shake = (self.shake - 28. * dt).max(0.);
    }
    pub fn clamp_to(&mut self, world_w: f32, world_h: f32) {
        self.x = self.x.clamp(0., (world_w - self.view_w).max(0.));
        self.y = self.y.clamp(0., (world_h - self.view_h).max(0.));
    }
    pub fn trigger_shake(&mut self, amount: f32) {
        self.shake = self.shake.max(amount.max(0.));
    }
    pub fn world_to_screen(&self, rect: Rect) -> Rect {
        Rect::new(rect.x - self.x, rect.y - self.y, rect.w, rect.h)
    }
}

/// Tilemap grid with AABB solid collision and deterministic BFS pathfinding.
#[derive(Clone, Debug)]
pub struct TileGrid {
    pub cols: usize,
    pub rows: usize,
    pub tile_size: f32,
    cells: Vec<u16>,
}

impl TileGrid {
    pub fn new(cols: usize, rows: usize, tile_size: f32) -> Self {
        Self {
            cols,
            rows,
            tile_size: tile_size.max(1.),
            cells: vec![0; cols * rows],
        }
    }
    pub fn get(&self, col: usize, row: usize) -> u16 {
        if col < self.cols && row < self.rows {
            self.cells[row * self.cols + col]
        } else {
            1
        }
    }
    pub fn set(&mut self, col: usize, row: usize, tile: u16) {
        if col < self.cols && row < self.rows {
            self.cells[row * self.cols + col] = tile;
        }
    }
    pub fn overlaps_solid(&self, rect: Rect) -> bool {
        if rect.w <= 0. || rect.h <= 0. {
            return false;
        }
        let min_c = (rect.x / self.tile_size).floor().max(0.) as usize;
        let max_c = (((rect.x + rect.w - 0.001) / self.tile_size).floor().max(0.) as usize)
            .min(self.cols.saturating_sub(1));
        let min_r = (rect.y / self.tile_size).floor().max(0.) as usize;
        let max_r = (((rect.y + rect.h - 0.001) / self.tile_size).floor().max(0.) as usize)
            .min(self.rows.saturating_sub(1));
        for r in min_r..=max_r {
            for c in min_c..=max_c {
                if self.get(c, r) != 0 {
                    return true;
                }
            }
        }
        false
    }
    /// Shortest 4-directional grid path avoiding non-zero (solid) tiles.
    pub fn find_path(
        &self,
        start: (usize, usize),
        goal: (usize, usize),
    ) -> Option<Vec<(usize, usize)>> {
        if start.0 >= self.cols
            || start.1 >= self.rows
            || goal.0 >= self.cols
            || goal.1 >= self.rows
            || self.get(goal.0, goal.1) != 0
        {
            return None;
        }
        let mut prev = vec![None; self.cols * self.rows];
        let mut seen = vec![false; self.cols * self.rows];
        let mut q = VecDeque::new();
        seen[start.1 * self.cols + start.0] = true;
        q.push_back(start);
        while let Some((x, y)) = q.pop_front() {
            if (x, y) == goal {
                let mut path = vec![goal];
                let mut cur = goal;
                while cur != start {
                    cur = prev[cur.1 * self.cols + cur.0]?;
                    path.push(cur);
                }
                path.reverse();
                return Some(path);
            }
            for (dx, dy) in [(1isize, 0), (-1, 0), (0, 1), (0, -1)] {
                let nx = x as isize + dx;
                let ny = y as isize + dy;
                if nx < 0 || ny < 0 || nx >= self.cols as isize || ny >= self.rows as isize {
                    continue;
                }
                let (ux, uy) = (nx as usize, ny as usize);
                let idx = uy * self.cols + ux;
                if !seen[idx] && self.cells[idx] == 0 {
                    seen[idx] = true;
                    prev[idx] = Some((x, y));
                    q.push_back((ux, uy));
                }
            }
        }
        None
    }
}

/// Health component with invulnerability cooldown after taking damage.
#[derive(Clone, Copy, Debug)]
pub struct Health {
    pub current: i32,
    pub max: i32,
    pub invuln: f32,
}

impl Health {
    pub fn new(max: i32) -> Self {
        let m = max.max(1);
        Self {
            current: m,
            max: m,
            invuln: 0.,
        }
    }
    pub fn tick(&mut self, dt: f32) {
        self.invuln = (self.invuln - dt).max(0.);
    }
    pub fn damage(&mut self, amount: i32, cooldown: f32) -> bool {
        if self.invuln > 0. || amount <= 0 || self.current <= 0 {
            return false;
        }
        self.current = (self.current - amount).max(0);
        self.invuln = cooldown.max(0.);
        true
    }
    pub fn heal(&mut self, amount: i32) {
        if amount > 0 && self.current > 0 {
            self.current = (self.current + amount).min(self.max);
        }
    }
    pub fn alive(&self) -> bool {
        self.current > 0
    }
}

/// Repeating or one-shot gameplay timer.
#[derive(Clone, Copy, Debug)]
pub struct Timer {
    pub interval: f32,
    elapsed: f32,
}

impl Timer {
    pub fn new(interval: f32) -> Self {
        Self {
            interval: interval.max(0.001),
            elapsed: 0.,
        }
    }
    pub fn tick(&mut self, dt: f32) -> bool {
        self.elapsed += dt.max(0.);
        if self.elapsed >= self.interval {
            self.elapsed -= self.interval;
            true
        } else {
            false
        }
    }
}

/// Smoothstep interpolation for procedural animation and UI transitions.
pub fn smoothstep(from: f32, to: f32, t: f32) -> f32 {
    let u = t.clamp(0., 1.);
    from + (to - from) * (u * u * (3. - 2. * u))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rng_is_deterministic() {
        let mut a = Rng::new(42);
        let mut b = Rng::new(42);
        for _ in 0..16 {
            assert_eq!(a.next_u64(), b.next_u64());
        }
    }

    #[test]
    fn camera_follows_clamps_and_shakes() {
        let mut cam = Camera2D::new(320., 180.);
        cam.trigger_shake(10.);
        cam.follow(400., 300., 10., 0.1);
        cam.clamp_to(500., 400.);
        assert!(cam.x > 0. && cam.x <= 180.);
        assert!(cam.shake < 10.);
    }

    #[test]
    fn tilegrid_collision_and_pathfinding() {
        let mut g = TileGrid::new(5, 5, 32.);
        for r in 0..4 {
            g.set(2, r, 1);
        }
        assert!(g.overlaps_solid(Rect::new(60., 10., 10., 10.)));
        assert!(!g.overlaps_solid(Rect::new(0., 0., 20., 20.)));
        let path = g.find_path((0, 0), (4, 0)).expect("path around wall");
        assert_eq!(path.first().copied(), Some((0, 0)));
        assert_eq!(path.last().copied(), Some((4, 0)));
        assert!(path.iter().all(|&(c, r)| g.get(c, r) == 0));
    }

    #[test]
    fn health_timer_and_smoothstep() {
        let mut hp = Health::new(3);
        assert!(hp.damage(1, 0.5));
        assert!(!hp.damage(1, 0.5));
        hp.tick(0.5);
        assert!(hp.damage(2, 0.5));
        assert!(!hp.alive());
        let mut tm = Timer::new(0.25);
        assert!(!tm.tick(0.1));
        assert!(tm.tick(0.2));
        assert_eq!(smoothstep(10., 20., 0.5), 15.);
    }
}
