// Paste into script.google.com while signed in to the sending Gmail account.
// Project settings > Script properties: add SECRET. Deploy > Web app: execute as Me, access Anyone.
function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret || d.secret !== secret) return ContentService.createTextOutput('denied');
  MailApp.sendEmail({ to: d.to, subject: d.subject, body: d.text, name: 'Hisaab' });
  return ContentService.createTextOutput('ok');
}
