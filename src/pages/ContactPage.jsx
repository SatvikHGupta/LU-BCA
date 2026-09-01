export default function ContactPage() {
  return (
    <div>
      <div className="note-header">
        <div className="breadcrumb">About</div>
        <h1>Contact</h1>
      </div>

      <p className="contact-intro">
        This notes viewer is built and maintained by Satvik Hemant Gupta.
        Feel free to reach out through any of the channels below.
      </p>

      <div className="contact-links">
        <a
          className="contact-link"
          href="https://github.com/SatvikHGupta"
          target="_blank"
          rel="noreferrer"
        >
          <span className="contact-icon">GH</span>
          <div>
            <div className="contact-label">GitHub</div>
            <div className="contact-value">SatvikHGupta</div>
          </div>
        </a>

        <a
          className="contact-link"
          href="https://www.linkedin.com/in/shg975/"
          target="_blank"
          rel="noreferrer"
        >
          <span className="contact-icon">IN</span>
          <div>
            <div className="contact-label">LinkedIn</div>
            <div className="contact-value">Satvik Hemant Gupta</div>
          </div>
        </a>

        <a className="contact-link" href="mailto:satvikhgupta@gmail.com">
          <span className="contact-icon">@</span>
          <div>
            <div className="contact-label">Email</div>
            <div className="contact-value">satvikhgupta@gmail.com</div>
          </div>
        </a>
      </div>
    </div>
  );
}
