use laravel::db::Transaction;

// `simple` keeps words as typed (no stemming), which suits chat in any language. Mention tokens `<@12>` are blanked so a
// user id is never searchable text. `Message::search` repeats this exact expression so the planner can use the index.
// Postgres only, like the rest of the app.
pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(
        "CREATE INDEX messages_body_search_index ON messages \
         USING GIN (to_tsvector('simple', regexp_replace(body, '<@[0-9]+>', ' ', 'g')))",
    )
    .statement()
    .await?;

    Ok(())
}
