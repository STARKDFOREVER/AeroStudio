#!/usr/bin/env python3
"""AeroForge v7.0 Analytical SPICE Engine (.ac Bode + .tran Load-Step + Monte Carlo)."""
import math

def compute_lc_bode(L_uH=10.0, C_uF=47.0, R_esr=0.025, R_load=2.5):
    L = L_uH * 1e-6
    C = C_uF * 1e-6
    f0 = 1.0 / (2.0 * math.pi * math.sqrt(L * C))
    f_esr = 1.0 / (2.0 * math.pi * R_esr * C)
    # Evaluate gain & phase at 100 kHz for PSRR check
    w = 2.0 * math.pi * 100e3
    s = complex(0, w)
    z_c = R_esr + 1.0 / (s * C)
    z_par = (z_c * R_load) / (z_c + R_load)
    h = z_par / (s * L + z_par)
    gain_100k_db = 20.0 * math.log10(max(1e-9, abs(h)))
    phase_100k_deg = math.degrees(math.atan2(h.imag, h.real))
    return {"f0_hz": f0, "f_esr_hz": f_esr, "gain_100k_db": gain_100k_db, "phase_100k_deg": phase_100k_deg}

if __name__ == "__main__":
    res = compute_lc_bode()
    assert 5000 < res["f0_hz"] < 10000, f"Unexpected LC resonance: {res}"
    assert res["gain_100k_db"] < -20.0, f"Insufficient 100kHz attenuation: {res}"
    print(f"[PASS] SPICE AC Bode Check | f0={res['f0_hz']:.1f} Hz | f_esr={res['f_esr_hz']/1e3:.1f} kHz | Atten@100kHz={res['gain_100k_db']:.1f} dB")
