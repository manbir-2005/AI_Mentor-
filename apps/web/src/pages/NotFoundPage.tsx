import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <div className="not-found">
      <p className="eyebrow">Off the path</p>
      <h1>This page isn't here.</h1>
      <p>The link may be old, or the feature may belong to a later phase. Everything you've done is still saved.</p>
      <div className="not-found__actions">
        <Link to="/" className="button button--large">Back to the start</Link>
        <Link to="/login" className="button button--quiet">Sign in instead</Link>
      </div>
    </div>
  );
}
