import nodemailer from 'nodemailer'

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS },
})

export async function sendBookingConfirmation(booking) {
  if (!process.env.MAIL_USER) return
  const { user, slot } = booking
  const time = new Date(slot.startTime).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
  const date = new Date(slot.session.date).toLocaleDateString('th-TH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })

  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to: user.email,
    subject: `ยืนยันการจองคิว #${slot.queueNumber} — ${slot.session.title}`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto">
        <h2 style="color:#0C447C">ยืนยันการจองคิวสำเร็จ</h2>
        <p>สวัสดีคุณ <strong>${user.name}</strong> (${user.studentId})</p>
        <div style="background:#E6F1FB;border-radius:8px;padding:16px;margin:16px 0">
          <p style="margin:4px 0"><strong>รอบ:</strong> ${slot.session.title}</p>
          <p style="margin:4px 0"><strong>วันที่:</strong> ${date}</p>
          <p style="margin:4px 0"><strong>คิวที่:</strong> #${slot.queueNumber}</p>
          <p style="margin:4px 0"><strong>เวลา:</strong> ${time} น.</p>
        </div>
        <p style="color:#666;font-size:13px">กรุณามาก่อนเวลาอย่างน้อย 5 นาที และคอยติดตามสถานะคิวในระบบ</p>
      </div>
    `,
  })
}

export async function sendQueueReminder(booking) {
  if (!process.env.MAIL_USER) return
  const { user, slot } = booking
  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to: user.email,
    subject: `แจ้งเตือน: คิว #${slot.queueNumber} ของคุณกำลังจะถึง`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto">
        <h2 style="color:#854F0B">คิวของคุณกำลังจะถึงแล้ว</h2>
        <p>คุณ <strong>${user.name}</strong> กรุณาเตรียมตัวได้เลย</p>
        <p>คิว <strong>#${slot.queueNumber}</strong> จะถึงในอีกไม่นาน</p>
      </div>
    `,
  })
}
