import { Link, useParams } from 'react-router-dom'
import { Glyph } from '../modules/Glyph'
import { moduleById } from '../modules/registry'

/** Route for /m/:id. Modules plug in here as they ship; until then, a holding page. */
export function ModulePage() {
  const { id = '' } = useParams()
  const meta = moduleById(id)

  if (!meta) {
    return (
      <div className="container holding">
        <h1 className="headline">Not found.</h1>
        <p className="lede">There is no topic called “{id}”.</p>
        <Link className="btn btn-primary" to="/">
          All topics
        </Link>
      </div>
    )
  }

  return (
    <div className="container holding">
      <div className="holding-art">
        <Glyph id={meta.id} />
      </div>
      <p className="eyebrow">Arriving in Phase {meta.phase}</p>
      <h1 className="headline">{meta.title}</h1>
      <p className="lede">{meta.tagline}</p>
      <div className="holding-ctas">
        <Link className="btn btn-primary" to="/">
          All topics
        </Link>
        <Link className="btn btn-quiet" to="/kit">
          Try the kit preview
        </Link>
      </div>
    </div>
  )
}
