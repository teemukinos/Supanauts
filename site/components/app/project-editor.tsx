'use client';
import {useEffect, useState, type FormEvent} from 'react';
import Link from 'next/link';
import {Button, PageHeader, Loading, ErrorMessage, request, useUnsaved} from './ui';
import {uploadMedia, useUploadPolicy} from './upload';

export default function ProjectEditor() {
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [id, setId] = useState<string|null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [imageId, setImageId] = useState<string|null>(null);
  const [progress, setProgress] = useState<number|null>(null);
  const uploadPolicy = useUploadPolicy();
  useUnsaved(dirty);

  async function load() {
    setError('');
    try {
      const home = await request<{projects:{id:string;revisions:{payload:{demo_url?:string;repository_url?:string;preview_source?:string;media?:string[]}}[]}[]}>('/api/community/home');
      const projectId = new URLSearchParams(window.location.search).get('id');
      if (projectId) {
        const project = home.projects.find(project => project.id === projectId);
        if (!project) throw Error('Project not found.');
        setId(projectId);
        setWebsiteUrl(project.revisions[0]?.payload.demo_url || project.revisions[0]?.payload.repository_url || '');
        const payload = project.revisions[0]?.payload;
        setImageId(payload?.preview_source === 'upload' ? payload.media?.[0] || null : null);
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
      const result = await request<{result:string;preview_status:'ready'|'unavailable'}>('/api/community/save-project', {id,payload:{website_url:websiteUrl,image_id:imageId}});
      setId(result.result);
      window.history.replaceState(null, '', '/member/projects/new?id=' + result.result);
      setDirty(false);
      setNotice(result.preview_status === 'ready'
        ? 'Submitted for review. Your project preview is ready. Any previously published version stays unchanged.'
        : 'Submitted for review without an image. You can add an optional preview image below and submit again.');
    } catch (error) {setError((error as Error).message);}
    finally {setBusy(false);}
  }

  return <main id="main">
    <PageHeader title="Share your project" description="Add your project URL. We retrieve its name, description and website preview image when available."/>
    <ErrorMessage error={error} retry={!ready ? load : undefined}/>
    {notice && <p role="status" className="member-notice">{notice}</p>}
    {!ready && !error && <Loading/>}
    {ready && <form className="panel form-stack" onSubmit={save}>
      <label>Website link<input name="website_url" type="url" required maxLength={1000} placeholder="https://example.com" disabled={busy}
        value={websiteUrl} onChange={event => {setWebsiteUrl(event.target.value);setDirty(true);setNotice('');}}/></label>
      <label>Preview image (optional)<input name="preview_image" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
        onChange={async event => {
          const file = event.target.files?.[0]; event.target.value = '';
          if (!file) return;
          setBusy(true);setError('');setNotice('');setProgress(0);
          try {
            const uploaded = await uploadMedia(file, {...uploadPolicy,videoMaxBytes:0}, setProgress);
            setImageId(uploaded.id);setDirty(true);
          } catch (error) {setError((error as Error).message);}
          finally {setBusy(false);setProgress(null);}
        }}/></label>
      <p className="fine-print">Use your own image if the website has no preview, or to replace it. JPEG, PNG or WebP, up to {Math.floor(uploadPolicy.imageMaxBytes / 1000000)} MB.</p>
      {progress !== null && <p role="status">Uploading image: {progress}%</p>}
      {imageId && <div className="project-upload-preview"><img src={'/api/media/' + imageId} alt="Your uploaded project preview" style={{maxWidth:'100%',maxHeight:220}}/>
        <Button type="button" variant="outline" disabled={busy} onClick={() => {setImageId(null);setDirty(true);setNotice('');}}>Use website image instead</Button></div>}
      <p className="fine-print">By submitting, you allow Supanauts to display your project and its preview image after review. Only upload images you have permission to share.</p>
      <div className="actions"><Button type="submit" disabled={busy}>{busy ? 'Preparing preview…' : 'Submit for review'}</Button></div>
    </form>}
    <p><Link href="/member/projects">Back to your projects</Link></p>
  </main>;
}
