'use client';

import {useEffect, useId, useRef, useState} from 'react';
import type {ProjectItem} from '../lib/participation';
import styles from './project-card.module.css';

export function HomepageImage({src, name, eager = false}: {src?: string; name: string; eager?: boolean}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return src && !failed
    ? <img className={styles.image} src={src} alt={`${name} homepage`} width={1440} height={900} loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(true)}/>
    : <div className={styles.unavailable}><span>Preview unavailable</span><small>Visit the website to explore this project.</small></div>;
}

export function ProjectCard({item}: {item: ProjectItem}) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLAnchorElement>(null);
  const heading = useId();
  const description = useId();
  const data = item.data;
  const path = `/projects/${item.slug}`;

  useEffect(() => {
    if (!open || !dialog.current) return;
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      trigger.current?.focus({preventScroll: true});
    };
  }, [open]);

  return <article className={styles.card}>
    <a ref={trigger} href={path} aria-haspopup="dialog" onClick={event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault(); setOpen(true);
    }}>
      <HomepageImage src={data.homepage_image} name={data.title}/>
      <div className={styles.caption}><h3>{data.title}</h3><span aria-hidden="true">↗</span></div>
    </a>
    {open && <dialog ref={dialog} className={styles.dialog} aria-labelledby={heading} aria-describedby={description}
      onKeyDown={event => {
        if (event.key !== 'Tab') return;
        const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]');
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {event.preventDefault(); last?.focus();}
        else if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first?.focus();}
      }}
      onCancel={event => {event.preventDefault(); setOpen(false);}}
      onClose={() => setOpen(false)}
      onClick={event => {if (event.target === event.currentTarget) {const bounds = event.currentTarget.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setOpen(false);}}}>
      <button className={styles.close} aria-label="Close project preview" onClick={() => setOpen(false)} autoFocus>×</button>
      <div className={styles.layout}>
        <div className={styles.preview}><HomepageImage src={data.homepage_image} name={data.title} eager/></div>
        <div className={styles.details}>
          <p className={styles.eyebrow}>COMMUNITY PROJECT</p>
          <h2 id={heading}>{data.title}</h2>
          <p id={description}>{data.description}</p>
          {data.demo_url && <a className="primary" href={data.demo_url} target="_blank" rel="noopener noreferrer">Visit website ↗</a>}
          <a className={styles.detailLink} href={path}>Project details</a>
        </div>
      </div>
    </dialog>}
  </article>;
}
