'use client';
import {useEffect, useState, type FormEvent} from 'react';
import Link from 'next/link';
import {Button, PageHeader, Loading, ErrorMessage, request, useUnsaved} from './ui';

export default function ProjectEditor() {
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [id, setId] = useState<string|null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useUnsaved(dirty);

  async function load() {
    setError('');
    try {
      const home = await request<{projects:{id:string;revisions:{payload:{demo_url?:string;repository_url?:string}}[]}[]}>('/api/community/home');
      const projectId = new URLSearchParams(window.location.search).get('id');
      if (projectId) {
        const project = home.projects.find(project => project.id === projectId);
        if (!project) throw Error('Project not found.');
        setId(projectId);
        setWebsiteUrl(project.revisions[0]?.payload.demo_url || project.revisions[0]?.payload.repository_url || '');
      }
      setReady(true);
    } catch (error) {setError((error as Error).message);}
  }
  useEffect(() => {void load();}, []);
  useEffect(() => {
    if (ready) return;
    const restore = () => {void load();};
    window.addEventListener('sessionrestored', restore);
    return () => window.removeEventListener('sessionrestored', restore);
  }, [ready]);

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);setError('');setNotice('');
    try {
      const result = await request<{result:string;preview_status:'ready'|'unavailable'}>('/api/community/save-project', {id,payload:{website_url:websiteUrl}});
      setId(result.result);
      window.history.replaceState(null, '', '/member/projects/new?id=' + result.result);
      setDirty(false);
      setNotice(result.preview_status === 'ready'
        ? 'Submitted for review. Your homepage preview is ready. Any previously published version stays unchanged.'
        : 'Submitted for review. Preview unavailable. Submit the same URL again to retry.');
    } catch (error) {setError((error as Error).message);}
    finally {setBusy(false);}
  }

  return <main id="main">
    <PageHeader title="Share your project" description="Add your project URL. We retrieve its name, description and homepage screenshot."/>
    <ErrorMessage error={error} retry={!ready ? load : undefined}/>
    {notice && <p role="status" className="member-notice">{notice}</p>}
    {!ready && !error && <Loading/>}
    {ready && <form className="panel form-stack" onSubmit={save}>
      <label>Website link<input name="website_url" type="url" required maxLength={1000} placeholder="https://example.com" disabled={busy}
        value={websiteUrl} onChange={event => {setWebsiteUrl(event.target.value);setDirty(true);setNotice('');}}/></label>
      <p className="fine-print">By submitting, you allow Supanauts to display your project and its homepage screenshot after review.</p>
      <div className="actions"><Button type="submit" disabled={busy}>{busy ? 'Preparing preview…' : 'Submit for review'}</Button></div>
    </form>}
    <p><Link href="/member/projects">Back to your projects</Link></p>
  </main>;
}
