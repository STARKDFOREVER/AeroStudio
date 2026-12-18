#!/usr/bin/env python3
"""AeroForge Companion Computer (Jetson / RPi) Offboard & ROS 2 uXRCE-DDS Simulator."""
import json
import math
import socket
import time


def run_offboard_loop(target_ip="127.0.0.1", target_port=14550, hz=20, duration_s=5.0):
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    t0 = time.time()
    sent = 0
    while time.time() - t0 < duration_s:
        t = time.time() - t0
        msg = {
            "topic": "/fmu/in/trajectory_setpoint",
            "timestamp_us": int(time.time() * 1e6),
            "position_ned": [round(3.0 * math.cos(0.5 * t), 3), round(3.0 * math.sin(0.5 * t), 3), -6.0],
            "yaw": round(0.5 * t, 3),
            "vio_healthy": True,
        }
        sock.sendto(json.dumps(msg).encode("utf-8"), (target_ip, target_port))
        sent += 1
        time.sleep(1.0 / hz)
    sock.close()
    print(f"[Companion Offboard] Published {sent} trajectory setpoints to {target_ip}:{target_port}")


if __name__ == "__main__":
    run_offboard_loop(duration_s=1.0)
