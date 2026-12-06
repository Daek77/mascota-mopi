-- Registro de eventos: única fuente de verdad del juego (SPEC §4).
CREATE TABLE IF NOT EXISTS eventos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  creado_en  TEXT NOT NULL,   -- momento real de la acción (ISO, UTC)
  fecha      TEXT NOT NULL,   -- día de negocio al que aplica (YYYY-MM-DD, Madrid)
  tipo       TEXT NOT NULL,
  datos      TEXT NOT NULL,   -- JSON
  rol        TEXT NOT NULL CHECK (rol IN ('equipo', 'admin', 'sistema'))
);
