//! AeroForge FC Suite v4.0 — Embedded Rust (Embassy Async) Target Skeleton
//! Target: STM32H743 / STM32H753 (thumbv7em-none-eabihf)
//! Zero-cost async tasks with compile-time DMA ownership & no data races.

#![no_std]
#![no_main]

use embassy_executor::Spawner;
use embassy_time::{Duration, Ticker};
// use embassy_stm32::spi::Spi;
// use embassy_stm32::usart::Uart;

#[derive(Clone, Copy, Default)]
pub struct ImuSample {
    pub gyro_rad_s: [f32; 3],
    pub accel_m_s2: [f32; 3],
    pub timestamp_us: u64,
}

/// 4 kHz Inner-Loop Rate Controller & IMU DMA Task
#[embassy_executor::task]
pub async fn rate_control_task() {
    let mut ticker = Ticker::every(Duration::from_micros(250)); // 4000 Hz
    loop {
        ticker.next().await;
        // 1. Await SPI1 DMA transfer from ICM-42688-P
        // 2. Apply Biquad + Bidirectional DShot RPM Notch Filter
        // 3. Run ES-EKF / INDI or Cascaded PID update
        // 4. Push 4x DShot600 frames via TIM1 DMA burst
    }
}

/// 100 Hz MAVLink v2 & Companion uXRCE-DDS Bridge Task
#[embassy_executor::task]
pub async fn telemetry_companion_task() {
    let mut ticker = Ticker::every(Duration::from_millis(10)); // 100 Hz
    loop {
        ticker.next().await;
        // Stream ODOMETRY / HEARTBEAT over UART4 DMA to Linux Companion VM / Jetson
    }
}

#[embassy_executor::main]
async fn main(spawner: Spawner) {
    spawner.spawn(rate_control_task()).unwrap();
    spawner.spawn(telemetry_companion_task()).unwrap();
}
