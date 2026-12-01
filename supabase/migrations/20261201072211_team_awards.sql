-- Hackathon award codes are reserved separately from the general rewards pool.
create table community_private.team_awards (
 id uuid primary key default gen_random_uuid(),
 event_name text not null,
 title text not null,
 code text not null unique,
 is_team boolean not null default false,
 source text not null,
 created_at timestamptz not null default now()
);
create table community_private.team_award_members (
 award_id uuid not null references community_private.team_awards(id),
 member_id uuid not null references community_private.members(id),
 primary key (award_id, member_id)
);
alter table community_private.team_awards enable row level security;
alter table community_private.team_award_members enable row level security;
revoke all on community_private.team_awards, community_private.team_award_members from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.community_my_rewards()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare member community_private.members;result jsonb;begin
 member:=community_private.current_member();
 select coalesce(jsonb_agg(jsonb_build_object('family',f.slug,'title',f.title,'code',i.code,'assigned_at',coalesce(c.assigned_at,l.assigned_at),'allocation_open',f.allocation_open,'eligible',community_private.member_reward_eligible(member.id,f.slug),'details',f.presentation,'state',case when c.id is null and l.inventory_id is null and not community_private.member_reward_eligible(member.id,f.slug) then 'Blocked' when not f.allocation_open or f.starts_at>now() then 'Not open' when f.ends_at<=now() then 'Expired' when community_private.available_reward_count(f.slug)=0 then 'Sold out' else 'Available' end) order by f.slug),'[]'::jsonb)
 into result from community_private.reward_families f
 left join community_private.claims c on c.member_id=member.id and c.family=f.slug
 left join community_private.legacy_credit_assignments l on f.slug='supabase-credits' and l.email=member.email
 left join community_private.inventory i on i.id=coalesce(c.inventory_id,l.inventory_id)
 where c.id is not null or l.inventory_id is not null
 or exists(select 1 from community_private.entitlements e where e.member_id=member.id and e.family=f.slug)
 or (f.slug='supabase-credits' and exists(select 1 from community_private.registrations r where r.member_id=member.id))
 or exists(select 1 from community_private.reward_eligibility_overrides o where o.member_id=member.id and o.family=f.slug);
 result:=result || coalesce((select jsonb_agg(jsonb_build_object(
   'family','team-award:'||a.id::text, 'title',a.title, 'code',a.code,
   'assigned_at',a.created_at, 'allocation_open',false, 'eligible',true,
   'details',jsonb_build_object('eligibility',a.event_name||' hackathon award',
      'instructions',case when a.is_team then 'This code is shared by your winning team. Coordinate redemption with your teammates.' else 'This code is reserved for your hackathon award.' end)
   ) order by a.event_name,a.title)
   from community_private.team_awards a
   join community_private.team_award_members am on am.award_id=a.id
   where am.member_id=member.id),'[]'::jsonb);
 return jsonb_build_object('email',member.email,'rewards',result);
end;$function$;

CREATE OR REPLACE FUNCTION public.community_claim_reward(p_family text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare member community_private.members; prior community_private.claims; legacy community_private.legacy_credit_assignments; item community_private.inventory; campaign community_private.reward_families; identity text;
begin
 member:=community_private.current_member();
 if left(p_family,11)='team-award:' then
  select a.code into item.code from community_private.team_awards a
  join community_private.team_award_members am on am.award_id=a.id
  where am.member_id=member.id and 'team-award:'||a.id::text=p_family;
  if not found then raise exception 'INELIGIBLE'; end if;
  return jsonb_build_object('code',item.code,'family',p_family,'existing',true);
 end if;
 identity:=community_private.reward_identity(member.email);
 perform pg_advisory_xact_lock(hashtextextended('community_reward:'||p_family||':'||identity,0));
 select * into prior from community_private.claims where member_id=member.id and family=p_family;
 if found then
  select * into item from community_private.inventory where id=prior.inventory_id;
  return jsonb_build_object('code',item.code,'family',item.family,'assigned_at',prior.assigned_at,'existing',true);
 end if;
 if p_family='supabase-credits' then
  select * into legacy from community_private.legacy_credit_assignments where email=member.email;
  if found then
   select * into item from community_private.inventory where id=legacy.inventory_id;
   return jsonb_build_object('code',item.code,'family',item.family,'assigned_at',legacy.assigned_at,'existing',true);
  end if;
  -- Amsterdam stripped plus tags for every provider. Preserve that legacy block only;
  -- new allocations use the narrower Gmail normalization above.
  if exists(select 1 from community_private.legacy_credit_assignments where legacy_identity=community_private.legacy_credit_identity(member.email)) then raise exception 'ALREADY_ALLOCATED';end if;
 end if;
 if not community_private.member_reward_eligible(member.id,p_family) then raise exception 'INELIGIBLE';end if;
 if exists(select 1 from community_private.claims where identity_key=identity and family=p_family) then raise exception 'ALREADY_ALLOCATED';end if;
 select * into campaign from community_private.reward_families where slug=p_family;
 if not found or not campaign.allocation_open then raise exception 'UNAVAILABLE';end if;
 if campaign.starts_at is not null and now()<campaign.starts_at then raise exception 'UNAVAILABLE';end if;
 if campaign.ends_at is not null and now()>=campaign.ends_at then raise exception 'EXPIRED';end if;
 select i.* into item from community_private.inventory i where i.family=p_family
 and not exists(select 1 from community_private.claims c where c.inventory_id=i.id)
 and not exists(select 1 from community_private.legacy_credit_assignments l where l.inventory_id=i.id)
 order by i.id for update of i skip locked limit 1;
 if not found then raise exception 'SOLD_OUT';end if;
 insert into community_private.claims(member_id,family,inventory_id,identity_key,source) values(member.id,p_family,item.id,identity,'authenticated_claim') returning * into prior;
 return jsonb_build_object('code',item.code,'family',item.family,'assigned_at',prior.assigned_at,'existing',false);
end;$function$;
