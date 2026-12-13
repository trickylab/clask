use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("channel_members", |table| {
            table.big_integer("last_read_message_id").nullable();
        })
        .await?;

    // Existing members start fully caught up; otherwise every old channel would open as unread.
    laravel::db::query!(
        "UPDATE channel_members SET last_read_message_id = \
         (SELECT MAX(id) FROM messages WHERE messages.channel_id = channel_members.channel_id)"
    )
    .statement()
    .await?;

    Ok(())
}
