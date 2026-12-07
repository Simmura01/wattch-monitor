/**
 * Engine simulasi beban listrik dan suhu untuk mode demo / GitHub Pages offline.
 */
window.WattchSimulator = (function () {
  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  function createSimulator() {
    let voltage = 221.0;
    let temp = 30.5;
    let humidity = 62.0;
    let energyKwh = 12.384;
    let targetLoadWatt = 60;
    let voltageDropActive = false;

    function setLoad(watts) {
      targetLoadWatt = Number(watts) || 0;
    }

    function setVoltageDrop(active) {
      voltageDropActive = Boolean(active);
    }

    function reset() {
      voltage = 221.0;
      temp = 30.5;
      humidity = 62.0;
      energyKwh = 0.0;
      voltageDropActive = false;
    }

    function step(intervalSeconds = 2) {
      const targetVoltage = voltageDropActive ? 188 : 221;
      const pullFactor = voltageDropActive ? 0.35 : 0.08;
      voltage = Math.min(240, Math.max(184, voltage + (targetVoltage - voltage) * pullFactor + randomBetween(-1.2, 1.2)));

      const pf = targetLoadWatt > 0 ? randomBetween(0.82, 0.93) : 0;
      const power = targetLoadWatt > 0 ? targetLoadWatt * randomBetween(0.97, 1.03) : 0;
      const current = power > 0 && voltage > 0 && pf > 0 ? power / (voltage * pf) : 0;

      temp += (28 + targetLoadWatt * 0.055 - temp) * 0.12 + randomBetween(-0.1, 0.1);
      humidity = Math.min(85, Math.max(30, humidity + (66 - (temp - 28) * 1.3 - humidity) * 0.15 + randomBetween(-0.3, 0.3)));
      energyKwh += (power * intervalSeconds) / 3600000;

      return {
        v: voltage,
        a: current,
        p: power,
        kwh: energyKwh,
        pf,
        t: temp,
        hu: humidity
      };
    }

    return {
      setLoad,
      setVoltageDrop,
      reset,
      step
    };
  }

  return { createSimulator };
})();
