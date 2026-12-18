import Link from 'next/link';

export default function NotFound() {
  return (
    <main>
      <div className="wrap mp">
        <div className="empty">
          <b>This page does not exist</b>
          The address may be mistyped. <Link className="textlink" href="/">Go to the scores</Link>
        </div>
      </div>
    </main>
  );
}
