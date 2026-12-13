export function Problems({ items }: { items: string[] }) {
  if (items.length === 0) return null
  return (
    <ul className="problems" role="alert">
      {items.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
  )
}
