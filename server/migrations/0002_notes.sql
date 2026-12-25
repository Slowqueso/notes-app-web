CREATE TABLE notes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  body       text NOT NULL DEFAULT '',
  note_date  date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  version    integer NOT NULL DEFAULT 1,
  search     tsvector GENERATED ALWAYS AS (to_tsvector('english', body)) STORED
);

CREATE INDEX notes_search_idx ON notes USING gin (search);
CREATE INDEX notes_day_idx ON notes (note_date DESC, created_at DESC) WHERE deleted_at IS NULL;
