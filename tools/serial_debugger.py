#!/usr/bin/env python3
"""AeroForge Hardware Serial / USB-CDC Debugger & MAVLink v2 Packet Sniffer."""
import argparse
import sys
import time


def parse_mavlink_v2_header(buf: bytes):
    if len(buf) >= 12 and buf[0] == 0xFD:
        plen = buf[1]
        seq = buf[4]
        sysid = buf[5]
        compid = buf[6]
        msgid = buf[7] | (buf[8] << 8) | (buf[9] << 16)
        return f"MAVLink2 len={plen} seq={seq} sys={sysid}:{compid} msgid={msgid}"
    return None


def main():
    parser = argparse.ArgumentParser(description="AeroForge Hardware Serial / USB-CDC Debugger")
    parser.add_argument("--port", default="/dev/ttyACM0", help="Serial / USB-CDC port")
    parser.add_argument("--baud", type=int, default=921600, help="Baud rate")
    parser.add_argument("--hex", action="store_true", help="Print raw hex dump")
    args = parser.parse_args()

    try:
        import serial
    except ImportError:
        print("pyserial not installed. Run: pip install pyserial", file=sys.stderr)
        sys.exit(1)

    print(f"[AeroForge Debugger] Opening {args.port} @ {args.baud} baud...")
    with serial.Serial(args.port, args.baud, timeout=0.1) as ser:
        while True:
            data = ser.read(256)
            if data:
                ts = time.strftime("%H:%M:%S")
                mav = parse_mavlink_v2_header(data)
                if mav:
                    print(f"[{ts}] {mav}")
                if args.hex or not mav:
                    print(f"[{ts}] HEX({len(data)}B): {data.hex(' ')}")


if __name__ == "__main__":
    main()
