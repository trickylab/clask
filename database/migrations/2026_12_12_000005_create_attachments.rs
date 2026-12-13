use laravel::db::Transaction;

// `channel_id` is kept apart from the message so an upload that is not sent yet is still tied to one channel.
pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("attachments", |table| {
            table.id();
            table.foreign_id("channel_id").constrained().cascade_on_delete();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.foreign_id("message_id").nullable().references("messages").cascade_on_delete();
            table.string("path");
            table.string("name");
            table.string("content_type").length(100);
            table.big_integer("size");
            table.timestamps();

            table.index(["message_id"]);
        })
        .await
}
