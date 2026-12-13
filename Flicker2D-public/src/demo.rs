use crate::engine::*;
const COLORS: [u32; 5] = [0xff5577, 0xff905b, 0xffd35c, 0x48e4c3, 0x839aff];
pub struct Breakout {
    paddle: Rect,
    ball: Rect,
    velocity: [f32; 2],
    bricks: Vec<(Rect, u32)>,
    playing: bool,
}
impl Default for Breakout {
    fn default() -> Self {
        let mut bricks = Vec::with_capacity(60);
        for (row, color) in COLORS.into_iter().enumerate() {
            for i in 0..12 {
                bricks.push((
                    Rect::new(22. + i as f32 * 50., 34. + row as f32 * 21., 46., 16.),
                    color,
                ))
            }
        }
        Self {
            paddle: Rect::new(276., 326., 88., 9.),
            ball: Rect::new(315., 315., 10., 10.),
            velocity: [165., -215.],
            bricks,
            playing: false,
        }
    }
}
impl Game for Breakout {
    fn update(&mut self, input: &Input, dt: f32) {
        if input.pressed(Key::R) {
            *self = Self::default();
            return;
        }
        let axis = (input.down(Key::Right) || input.down(Key::D)) as i8
            - (input.down(Key::Left) || input.down(Key::A)) as i8;
        self.paddle.x = (self.paddle.x + axis as f32 * 410. * dt).clamp(0., WIDTH - self.paddle.w);
        if !self.playing {
            self.ball.x = self.paddle.x + 39.;
            self.ball.y = 315.;
            self.playing = input.pressed(Key::Space);
            return;
        }
        let prev = self.ball;
        self.ball.x += self.velocity[0] * dt;
        self.ball.y += self.velocity[1] * dt;
        if self.ball.x < 0. || self.ball.x > WIDTH - self.ball.w {
            self.ball.x = self.ball.x.clamp(0., WIDTH - self.ball.w);
            self.velocity[0] *= -1.;
        }
        if self.ball.y < 0. {
            self.ball.y = 0.;
            self.velocity[1] = self.velocity[1].abs()
        }
        if self.ball.y > HEIGHT {
            *self = Self::default();
            return;
        }
        if self.velocity[1] > 0. && self.ball.overlaps(self.paddle) {
            self.ball.y = self.paddle.y - self.ball.h;
            self.velocity = [(self.ball.x + 5. - self.paddle.x - 44.) * 5., -230.];
        }
        if let Some(i) = self.bricks.iter().position(|(r, _)| self.ball.overlaps(*r)) {
            let (r, _) = self.bricks.swap_remove(i);
            let axis = if prev.x + prev.w <= r.x || prev.x >= r.x + r.w {
                0
            } else {
                1
            };
            self.velocity[axis] *= -1.;
            self.ball = prev;
            if self.bricks.is_empty() {
                *self = Self::default()
            }
        }
    }
    fn draw(&self, c: &mut Canvas) {
        c.rect(Rect::new(0., 0., WIDTH, HEIGHT), 0x0d1024);
        for i in 0..40 {
            for j in 0..23 {
                c.rect(Rect::new(i as f32 * 16., j as f32 * 16., 1., 1.), 0x343856)
            }
        }
        for &(r, color) in &self.bricks {
            c.rect(r, color);
            c.rect(Rect::new(r.x, r.y, r.w, 2.), 0xffebdb)
        }
        c.rect(self.paddle, 0x53fae1);
        c.rect(self.ball, 0xffffff);
        if !self.playing {
            for i in 0..6 {
                c.rect(
                    Rect::new(
                        self.ball.x + 7. + i as f32 * 6.,
                        self.ball.y - 11. - i as f32 * 8.,
                        3.,
                        4.,
                    ),
                    0x8792b2,
                )
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ball_breaks_brick_and_bounces() {
        let mut g = Breakout {
            playing: true,
            ..Default::default()
        };
        for _ in 0..110 {
            g.update(&Input::default(), DT);
            if g.bricks.len() < 60 {
                break;
            }
        }
        assert_eq!(g.bricks.len(), 59);
        assert!(g.velocity[1] > 0.);
    }
    #[test]
    fn miss_resets_round() {
        let mut g = Breakout {
            playing: true,
            ..Default::default()
        };
        g.ball.y = HEIGHT + 5.;
        g.update(&Input::default(), DT);
        assert!(!g.playing);
    }
}
