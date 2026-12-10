use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("workspaces", |table| {
            table.id();
            table.string("name");
            table.string("slug").unique();
            table.foreign_id("created_by").references("users").cascade_on_delete();
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("workspace_members", |table| {
            table.id();
            table.foreign_id("workspace_id").constrained().cascade_on_delete();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("role").default("member");
            table.timestamps();

            table.unique(["workspace_id", "user_id"]);
        })
        .await
}
