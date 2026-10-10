/**
 * The public URL of an event: /events/{id}/{slug}.
 *
 * The id is the identity and the slug is the readable half. Only the id is required to
 * open the page - the slug is decoration - so callers that hold nothing but an id still
 * get a working link, and a shared link keeps working after the event is renamed.
 */
export const eventPath = ({ id, slug }) => `/events/${id}${slug ? `/${slug}` : ''}`;

/** The same URL inside the attendee space: /attendee/events/{id}/{slug}. */
export const attendeeEventPath = ({ id, slug }) =>
  `/attendee/events/${id}${slug ? `/${slug}` : ''}`;
