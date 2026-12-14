export default function ContactPage() {
  const contributeMailto =
    'mailto:satvikhgupta@gmail.com' +
    '?subject=' +
    encodeURIComponent('Notes/PYQs contribution') +
    '&body=' +
    encodeURIComponent(
      'Hey Satvik,\n\nI have some notes/PYQs to share:\n\nSubject:\nSemester:\n\n(attach files here)\n'
    );

  return (
    <div className="contact-page">
      <div className="note-header">
        <div className="breadcrumb">About</div>
        <h1>Contact</h1>
      </div>

      <p className="contact-intro">
        These are my semester notes and PYQs, put together while going
        through LU's BCA program myself. If something's wrong, missing, or
        you've got notes worth adding - this is where to send it.
      </p>

      <a href={contributeMailto} className="notes-callout">
        <p className="notes-callout-heading">Have notes or PYQs?</p>
        <p className="notes-callout-body">
          Send them to satvikhgupta@gmail.com and I'll add anything useful
          here for the next batch too.
        </p>
      </a>

      <div className="contact-list">
        <a
          className="contact-row"
          href="https://github.com/SatvikHGupta"
          target="_blank"
          rel="noreferrer"
        >
          <span className="contact-row-icon">GH</span>
          <div>
            <div className="contact-row-label">GitHub</div>
            <div className="contact-row-value">SatvikHGupta</div>
          </div>
        </a>

        <a
          className="contact-row"
          href="https://www.linkedin.com/in/shg975/"
          target="_blank"
          rel="noreferrer"
        >
          <span className="contact-row-icon">IN</span>
          <div>
            <div className="contact-row-label">LinkedIn</div>
            <div className="contact-row-value">Satvik Hemant Gupta</div>
          </div>
        </a>

        <a className="contact-row" href="mailto:satvikhgupta@gmail.com">
          <span className="contact-row-icon">@</span>
          <div>
            <div className="contact-row-label">Email</div>
            <div className="contact-row-value">satvikhgupta@gmail.com</div>
          </div>
        </a>
      </div>
    </div>
  );
}
