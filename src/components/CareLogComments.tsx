"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, CornerDownRight, Send, Pencil, Trash2, X } from "lucide-react";
import {
  createFeedComment, deleteFeedComment, editFeedComment,
  type FeedActionResult,
} from "../app/actions/feed-actions";

export type FeedComment = {
  id: number;
  user_id: string;
  parent_comment_id: number | null;
  body: string;
  created_at: string;
  edited_at: string | null;
  profiles: {
    username: string | null;
    full_name: string | null;
    avatar_url: string | null;
  } | null;
};

function CommentForm({ careLogId, parentId }: { careLogId: number; parentId?: number }) {
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [result, formAction, pending] = useActionState<FeedActionResult | null, FormData>(createFeedComment, null);

  useEffect(() => {
    if (result?.ok) {
      formRef.current?.reset();
      router.refresh();
    }
  }, [result, router]);

  return (
    <form ref={formRef} action={formAction} className="mt-3 flex min-w-0 items-center gap-2">
      <input type="hidden" name="care_log_id" value={careLogId} />
      {parentId && <input type="hidden" name="parent_comment_id" value={parentId} />}
      <label className="min-w-0 flex-1">
        <span className="sr-only">{parentId ? "Write a reply" : "Write a comment"}</span>
        <input type="text" name="body" maxLength={1000} required
          placeholder={parentId ? "Write a reply..." : "Add a comment..."}
          className="min-h-11 w-full min-w-0 rounded-xl border border-[#4a2c14]/20 bg-white px-3 text-base outline-none focus:border-[#455411]" />
      </label>
      <button type="submit" disabled={pending} aria-label={parentId ? "Send reply" : "Send comment"}
        title={parentId ? "Send reply" : "Send comment"}
        className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl bg-[#455411] text-white disabled:opacity-50">
        <Send size={18} aria-hidden="true" />
      </button>
      {result && !result.ok && <p role="alert" className="basis-full text-xs text-red-800">{result.message}</p>}
    </form>
  );
}

function CommentRow({
  comment, replies, careLogId, currentUserId, depth = 0,
}: {
  comment: FeedComment;
  replies: FeedComment[];
  careLogId: number;
  currentUserId: string | null;
  depth?: number;
}) {
  const router = useRouter();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(comment.body);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const owner = currentUserId === comment.user_id;
  const name = comment.profiles?.username ?? comment.profiles?.full_name ?? "Grower";

  function update(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await editFeedComment(comment.id, body);
      setMessage(result.message);
      if (result.ok) { setEditing(false); router.refresh(); }
    });
  }

  function remove() {
    if (!window.confirm("Delete this comment" + (replies.length ? " and its replies" : "") + "?")) return;
    startTransition(async () => {
      const result = await deleteFeedComment(comment.id);
      setMessage(result.message);
      if (result.ok) router.refresh();
    });
  }

  return (
    <li className={"min-w-0 rounded-xl bg-white/70 px-3 py-3 " + (depth ? "ml-4 border-l-2 border-[#455411]/25 sm:ml-8" : "")}>
      <div className="flex min-w-0 items-start gap-2">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#455411]/15 text-xs font-bold text-[#455411]">
          {name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 text-xs">
            <strong className="text-[#455411]">@{name}</strong>
            <time className="text-stone-500" dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleDateString()}</time>
            {comment.edited_at && <span className="text-stone-500">edited</span>}
          </div>
          {editing ? (
            <form onSubmit={update} className="mt-2 space-y-2">
              <textarea value={body} onChange={event => setBody(event.target.value)} maxLength={1000} required rows={2}
                className="w-full rounded-lg border border-stone-300 bg-white p-2 text-sm" />
              <div className="flex gap-3">
                <button type="submit" disabled={pending} className="text-xs font-bold text-[#455411]">Save</button>
                <button type="button" onClick={() => { setEditing(false); setBody(comment.body); }} className="inline-flex items-center gap-1 text-xs"><X size={12} /> Cancel</button>
              </div>
            </form>
          ) : <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{comment.body}</p>}
          {!editing && (
            <div className="mt-2 flex flex-wrap items-center gap-4">
              {depth === 0 && currentUserId && (
                <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-[#455411]"
                  onClick={() => setReplying(value => !value)} aria-expanded={replying}>
                  <CornerDownRight size={13} /> Reply
                </button>
              )}
              {owner && (
                <>
                  <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold" onClick={() => setEditing(true)}><Pencil size={12} /> Edit</button>
                  <button type="button" disabled={pending} className="inline-flex items-center gap-1 text-xs font-semibold text-red-800" onClick={remove}><Trash2 size={12} /> Delete</button>
                </>
              )}
            </div>
          )}
          {message && <p role="status" className="mt-2 text-xs text-stone-600">{message}</p>}
          {replying && <CommentForm careLogId={careLogId} parentId={comment.id} />}
        </div>
      </div>
      {depth === 0 && replies.length > 0 && (
        <ul className="mt-2 space-y-2">
          {replies.map(reply => <CommentRow key={reply.id} comment={reply} replies={[]} careLogId={careLogId} currentUserId={currentUserId} depth={1} />)}
        </ul>
      )}
    </li>
  );
}

export default function CareLogComments({
  careLogId, comments, currentUserId,
}: {
  careLogId: number; comments: FeedComment[]; currentUserId: string | null;
}) {
  const roots = comments.filter(comment => comment.parent_comment_id === null)
    .sort((a,b) => a.created_at.localeCompare(b.created_at));
  const children = comments.filter(comment => comment.parent_comment_id !== null)
    .sort((a,b) => a.created_at.localeCompare(b.created_at));
  return (
    <details className="group mt-4 rounded-xl border-t border-[#4a2c14]/10 pt-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-[#455411] [&::-webkit-details-marker]:hidden">
        <MessageCircle size={17} aria-hidden="true" />
        {comments.length ? comments.length + " comment" + (comments.length === 1 ? "" : "s") : "Add a comment"}
        <span className="ml-auto text-xs text-[#455411]/80 group-open:hidden">View conversation</span>
        <span className="ml-auto hidden text-xs text-[#455411]/80 group-open:inline">Hide</span>
      </summary>
      <div className="mt-3 space-y-3">
        {roots.length > 0 && <ul className="space-y-2">
          {roots.map(comment =>
            <CommentRow key={comment.id} comment={comment}
              replies={children.filter(reply => reply.parent_comment_id === comment.id)}
              careLogId={careLogId} currentUserId={currentUserId} />)}
        </ul>}
        {currentUserId ? <CommentForm careLogId={careLogId} /> :
          <p className="text-sm">Sign in to join the conversation.</p>}
      </div>
    </details>
  );
}
