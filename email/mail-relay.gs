function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret || d.secret !== secret) return ContentService.createTextOutput('denied');
  MailApp.sendEmail({ to: d.to, subject: d.subject, body: d.text, name: 'RiSplit' });
  return ContentService.createTextOutput('ok');
}
