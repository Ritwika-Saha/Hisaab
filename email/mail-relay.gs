function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return ContentService.createTextOutput('denied');
    }
    const d = JSON.parse(e.postData.contents);
    const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
    if (!secret || d.secret !== secret) return ContentService.createTextOutput('denied');
    if (!d.to || !d.subject || !d.text) return ContentService.createTextOutput('invalid');
    MailApp.sendEmail({ to: String(d.to), subject: String(d.subject), body: String(d.text), name: 'RiSplit' });
    return ContentService.createTextOutput('ok');
  } catch (err) {
    return ContentService.createTextOutput('error');
  }
}
