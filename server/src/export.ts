import { Readable } from "node:stream";
import { Zip, ZipDeflate, strToU8 } from "fflate";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { deriveTitle, type Row } from "./notes.js";

const sanitiseTitle = (title: string) =>
  title
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, 60)
    .trim() || "Untitled";

/** Streams a zip of all non-trashed Notes: <note_date>/<title>-<short id>.md with YAML frontmatter. */
export function registerExport(app: FastifyInstance, pool: pg.Pool) {
  app.get("/api/export", async (_req, reply) => {
    const { rows } = await pool.query<Pick<Row, "id" | "body" | "note_date" | "created_at" | "updated_at">>(
      "SELECT id, body, note_date, created_at, updated_at FROM notes WHERE deleted_at IS NULL ORDER BY note_date, created_at",
    );
    const stream = new Readable({ read() {} });
    const zip = new Zip((err, chunk, final) => {
      if (err) return stream.destroy(err);
      stream.push(chunk);
      if (final) stream.push(null);
    });
    for (const r of rows) {
      const name = `${r.note_date}/${sanitiseTitle(deriveTitle(r.body))}-${r.id.slice(0, 8)}.md`;
      const file = new ZipDeflate(name);
      zip.add(file);
      file.push(
        strToU8(
          `---\nnote_date: ${r.note_date}\ncreated_at: ${r.created_at.toISOString()}\nupdated_at: ${r.updated_at.toISOString()}\n---\n${r.body}`,
        ),
        true,
      );
    }
    zip.end();
    // The archive name uses the server's UTC day (the zip is not tied to any Note Date, which are plain calendar dates).
    const day = new Date().toISOString().slice(0, 10);
    return reply
      .header("content-type", "application/zip")
      .header("content-disposition", `attachment; filename="notes-export-${day}.zip"`)
      .send(stream);
  });
}
