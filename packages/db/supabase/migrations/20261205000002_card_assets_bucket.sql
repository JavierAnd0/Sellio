-- Imágenes de las tarjetas (sello propio, plan Elite). Bucket público: el pase
-- de Wallet, el póster y la vista previa leen la URL pública, igual que el logo.
-- Cada negocio escribe solo en su carpeta (`<org_id>/...`) y solo owner/admin.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-assets', 'card-assets', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "card-assets: owner/admin suben a su carpeta"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'card-assets'
    and coalesce(public.org_role_of(((storage.foldername(name))[1])::uuid, auth.uid())::text, '') in ('owner', 'admin')
  );

create policy "card-assets: owner/admin reemplazan en su carpeta"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'card-assets'
    and coalesce(public.org_role_of(((storage.foldername(name))[1])::uuid, auth.uid())::text, '') in ('owner', 'admin')
  );

create policy "card-assets: owner/admin borran en su carpeta"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'card-assets'
    and coalesce(public.org_role_of(((storage.foldername(name))[1])::uuid, auth.uid())::text, '') in ('owner', 'admin')
  );

-- Leer la fila hace falta para reemplazar (upsert); la imagen en sí ya es pública.
create policy "card-assets: miembros leen su carpeta"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'card-assets'
    and public.is_org_member(((storage.foldername(name))[1])::uuid, auth.uid())
  );
