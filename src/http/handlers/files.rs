use laravel::http::{Created, UploadedFile};
use laravel::model::create;
use laravel::prelude::*;
use laravel::storage::{self, FileResponse};
use laravel::validation::invalid;

use crate::models::{Attachment, AttachmentView, Channel, ChannelPolicy, Message, MessagePolicy, User};

#[laravel::input]
#[validate(authenticated)]
pub struct Upload {
    #[validate(required, max_kilobytes(10240))]
    file: UploadedFile,
}

// Stored unattached. It joins a message when the sender posts, and until then only the uploader can fetch it.
pub async fn store(
    Authenticated(user): Authenticated<User>,
    channel: Channel,
    Valid(form): Valid<Upload>,
) -> laravel::Result<Created<AttachmentView>> {
    user.authorize(MessagePolicy::create, &channel).await?;

    Attachment::purge_stale().await?;
    if Attachment::unsent_count(user.id).await? >= Attachment::MAX_UNSENT {
        invalid!(file => "You have too many files waiting to be sent. Send or remove some first.");
    }

    let path = form.file.store("attachments").await?;
    let attachment = create!(Attachment {
        channel_id: channel.id,
        user_id: user.id,
        path: &path,
        name: Attachment::clean_name(form.file.client_name()),
        content_type: form.file.content_type().unwrap_or(Attachment::UNKNOWN_TYPE),
        size: form.file.size(),
    })
    .await;

    match attachment {
        Ok(attachment) => Ok(Created(attachment.view())),
        Err(error) => {
            let _ = storage::delete(&path).await;
            Err(error)
        }
    }
}

pub async fn show(Authenticated(user): Authenticated<User>, attachment: Attachment) -> laravel::Result<FileResponse> {
    match attachment.message_id {
        Some(message_id) => {
            let message = Message::find_or_fail(message_id).await?;
            laravel::abort_if(message.deleted_at.is_some(), 404)?;
            let channel = Channel::find_or_fail(attachment.channel_id).await?;
            user.authorize(ChannelPolicy::view, &channel).await?;
        }
        None => laravel::abort_if(attachment.user_id != user.id, 404)?,
    }

    // Anything the bytes did not prove to be a plain picture is only ever downloaded, as opaque bytes.
    Ok(if attachment.is_image() {
        storage::response(&attachment.path)?
            .name(&attachment.name)
            .content_type(&attachment.content_type)
    } else {
        storage::download(&attachment.path)?
            .name(&attachment.name)
            .content_type(Attachment::UNKNOWN_TYPE)
    })
}
