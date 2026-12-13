use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("channels", |table| {
            table.boolean("is_dm").default(false);
        })
        .await
}
