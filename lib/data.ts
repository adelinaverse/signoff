import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { createClient } from './supabase/server';
import type { HashtagList } from './hashtags';
import type {
  Approval, CaptionSuggestion, Comment, MediaItem, MediaView, PlatformVersion, Post, PostVersion, Role, Workspace,
} from './types';

type Supa = Awaited<ReturnType<typeof createClient>>;

export const getSession = cache(async () => {
  const supabase = await createClient();
  // Verified locally from the sign-in token, so no round trip to the auth server
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect('/login');
  const user = { id: claims.sub, email: (claims.email as string | undefined) ?? '' };
  const { data: isAdmin } = await supabase.rpc('is_agency_admin');
  return { supabase, user, isAdmin: Boolean(isAdmin) };
});

export async function requireAdmin() {
  const session = await getSession();
  if (!session.isAdmin) redirect('/');
  return session;
}

export const getWorkspaceContext = cache(async (workspaceId: string) => {
  const session = await getSession();
  const { supabase, user, isAdmin } = session;
  // Fetched side by side rather than one after the other
  const [{ data: workspace }, { data: m }] = await Promise.all([
    supabase.from('workspaces').select('*').eq('id', workspaceId).maybeSingle<Workspace>(),
    isAdmin
      ? Promise.resolve({ data: null })
      : supabase.from('workspace_members').select('role')
        .eq('workspace_id', workspaceId).eq('user_id', user.id).maybeSingle<{ role: Role }>(),
  ]);
  if (!workspace) notFound();

  let role: Role = 'admin';
  if (!isAdmin) {
    if (!m) notFound();
    role = m.role;
  }

  const logoUrl = workspace.logo_path ? (await signUrls(supabase, [workspace.logo_path]))[workspace.logo_path] : null;
  return { ...session, workspace, role, logoUrl };
});

export async function signUrls(supabase: Supa, paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return {};
  const { data } = await supabase.storage.from('media').createSignedUrls(unique, 60 * 60 * 4);
  const out: Record<string, string> = {};
  for (const row of data ?? []) if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  return out;
}

export async function withUrls(supabase: Supa, media: MediaItem[]): Promise<MediaView[]> {
  const urls = await signUrls(supabase, media.map((m) => m.storage_path));
  return media.map((m) => ({ ...m, url: urls[m.storage_path] ?? '' }));
}

const AUTHOR = 'author:profiles(email, full_name)';

export async function loadPost(supabase: Supa, postId: string) {
  const { data: post } = await supabase.from('posts').select('*').eq('id', postId).maybeSingle<Post>();
  if (!post) notFound();

  const [media, platforms, comments, suggestions, approvals, versions] = await Promise.all([
    supabase.from('media_items').select('*').eq('post_id', postId).order('position').returns<MediaItem[]>(),
    supabase.from('platform_versions').select('*').eq('post_id', postId).returns<PlatformVersion[]>(),
    supabase.from('comments').select(`*, ${AUTHOR}`).eq('post_id', postId).order('created_at').returns<Comment[]>(),
    supabase.from('caption_suggestions').select(`*, ${AUTHOR}`).eq('post_id', postId).order('created_at').returns<CaptionSuggestion[]>(),
    supabase.from('approvals').select(`*, ${AUTHOR}`).eq('post_id', postId).order('created_at').returns<Approval[]>(),
    supabase.from('post_versions').select('*').eq('post_id', postId).order('version', { ascending: false }).returns<PostVersion[]>(),
  ]);

  return {
    post,
    media: await withUrls(supabase, media.data ?? []),
    platforms: platforms.data ?? [],
    comments: comments.data ?? [],
    suggestions: suggestions.data ?? [],
    approvals: approvals.data ?? [],
    versions: versions.data ?? [],
  };
}

export type LoadedPost = Awaited<ReturnType<typeof loadPost>>;

export function displayName(p: { email: string; full_name: string | null } | null | undefined) {
  if (!p) return 'Someone';
  return p.full_name || p.email.split('@')[0];
}

/** A client's hashtag list, or an empty one (also before the 0004 migration has been run) */
export async function loadHashtagList(supabase: Supa, workspaceId: string): Promise<HashtagList> {
  const { data, error } = await supabase.from('hashtag_lists').select('groups, retired').eq('workspace_id', workspaceId).maybeSingle();
  if (error || !data) return { groups: [], retired: [] };
  return { groups: (data.groups as HashtagList['groups']) ?? [], retired: (data.retired as string[]) ?? [] };
}
