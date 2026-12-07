/** Kopfzeile einer Gruppe: nur der Name (Supersatz/Zirkel) in Großbuchstaben, damit „90 s“ lesbar bleibt. */
export function GroupHead({ label }: { label: string }) {
  const cut = label.indexOf(' · ');
  return <><span className="group-name">{label.slice(0, cut)}</span>{label.slice(cut)}</>;
}
