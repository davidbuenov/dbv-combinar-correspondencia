// =============================================================================
// dbv-combinar-correspondencia — Control de velocidad (throttling) y backoff anti-bloqueo
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-09

use rand::Rng;
use serde::{Deserialize, Serialize};

/// Configuración del limitador de velocidad de envío (@spec REQ-09).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ThrottleConfig {
    /// Pausa mínima entre correos (segundos).
    pub delay_min_secs: u64,
    /// Pausa máxima entre correos (segundos, para variación natural).
    pub delay_max_secs: u64,
    /// Tras cada `batch_pause_every` correos, aplica una pausa larga (0 = desactivado).
    pub batch_pause_every: usize,
    /// Duración de la pausa larga por bloque (segundos).
    pub batch_pause_secs: u64,
    /// Reintentos automáticos ante fallos transitorios (429 / timeout / 4xx SMTP).
    pub max_retries: u32,
}

impl Default for ThrottleConfig {
    /// Preset seguro por defecto («Institucional seguro @uma.es»): 3–5 s + pausa de 45 s cada 25 correos.
    fn default() -> Self {
        Self {
            delay_min_secs: 3,
            delay_max_secs: 5,
            batch_pause_every: 25,
            batch_pause_secs: 45,
            max_retries: 2,
        }
    }
}

/// Presets rápidos disponibles en la UI (@spec REQ-09).
pub fn preset_config(name: &str) -> ThrottleConfig {
    match name {
        "fast" => ThrottleConfig {
            delay_min_secs: 1,
            delay_max_secs: 2,
            batch_pause_every: 50,
            batch_pause_secs: 20,
            max_retries: 2,
        },
        "conservative" => ThrottleConfig {
            delay_min_secs: 6,
            delay_max_secs: 10,
            batch_pause_every: 15,
            batch_pause_secs: 90,
            max_retries: 3,
        },
        _ => ThrottleConfig::default(),
    }
}

/// Calcula los milisegundos de espera tras enviar el correo número `sent_so_far` (base 1) (@spec REQ-09).
pub fn next_delay_ms(config: &ThrottleConfig, sent_so_far: usize) -> u64 {
    if sent_so_far == 0 {
        return 0;
    }
    let lo = config.delay_min_secs;
    let hi = config.delay_max_secs.max(lo);
    let base_secs = if hi > lo {
        rand::thread_rng().gen_range(lo..=hi)
    } else {
        lo
    };
    let extra_secs = if config.batch_pause_every > 0
        && sent_so_far.is_multiple_of(config.batch_pause_every)
    {
        config.batch_pause_secs
    } else {
        0
    };
    (base_secs.saturating_add(extra_secs)).saturating_mul(1000)
}

/// Estima la duración total aproximada del lote en segundos (@spec REQ-09, REQ-10).
pub fn estimate_total_seconds(config: &ThrottleConfig, total_recipients: usize) -> u64 {
    if total_recipients <= 1 {
        return 0;
    }
    let gaps = (total_recipients - 1) as u64;
    let avg_delay = (config.delay_min_secs + config.delay_max_secs.max(config.delay_min_secs)) / 2;
    let long_pauses = (total_recipients - 1)
        .checked_div(config.batch_pause_every)
        .unwrap_or(0) as u64;
    gaps.saturating_mul(avg_delay)
        .saturating_add(long_pauses.saturating_mul(config.batch_pause_secs))
}

/// Calcula el backoff exponencial (ms) ante un error transitorio (@spec REQ-09).
pub fn backoff_delay_ms(attempt: u32) -> u64 {
    let shift = attempt.min(5);
    let secs = 2u64.saturating_pow(shift).saturating_mul(2);
    secs.saturating_mul(1000)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-09
    #[test]
    fn estimates_duration_including_batch_pauses() {
        let cfg = ThrottleConfig {
            delay_min_secs: 2,
            delay_max_secs: 2,
            batch_pause_every: 3,
            batch_pause_secs: 10,
            max_retries: 2,
        };
        // 6 destinatarios => 5 huecos de 2s (10s) + 1 pausa larga tras el 3º (10s) = 20s
        assert_eq!(estimate_total_seconds(&cfg, 6), 20);
        assert_eq!(next_delay_ms(&cfg, 1), 2000);
        assert_eq!(next_delay_ms(&cfg, 3), 12_000);
    }

    /// @spec REQ-09
    #[test]
    fn exponential_backoff_scales_safely() {
        assert_eq!(backoff_delay_ms(0), 2000);
        assert_eq!(backoff_delay_ms(1), 4000);
        assert_eq!(backoff_delay_ms(2), 8000);
    }
}
