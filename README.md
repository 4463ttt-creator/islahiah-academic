# ระบบติดตามงานวิชาการ โรงเรียนอิสลาฮียะห์ (Academic Affairs Hub)

## วิธีนำขึ้นออนไลน์บน Render (`https://islahiah-academic.onrender.com`) โดยเก็บข้อมูลถาวรใน Google Sheets

### ขั้นที่ 1: สร้าง Google Sheet ฐานข้อมูล (ทำครั้งเดียว)
1. สร้าง Google Sheet เปล่า 1 ไฟล์ (ตั้งชื่อเช่น `ฐานข้อมูลงานวิชาการ อิสลาฮียะห์`)
2. ไปที่เมนู **ส่วนขยาย (Extensions)** → **Apps Script**
3. คัดลอกโค้ดจากเมนู **เชื่อมต่อ Google Sheets** ในเว็บแอปไปวาง → กดบันทึก
4. กด **ทำให้ใช้งานได้ (Deploy)** → **การทำให้ใช้งานได้รายการใหม่** → เลือกประเภท **เว็บแอป (Web app)** → ผู้มีสิทธิ์เข้าถึงเลือก **ทุกคน (Anyone)**
5. คัดลอก URL ที่ลงท้ายด้วย `/exec` เก็บไว้

### ขั้นที่ 2: อัปโหลดโค้ดขึ้น GitHub (ฟรี)
1. ไปที่ https://github.com แล้วสมัคร/เข้าสู่ระบบ
2. กด **New** สร้าง Repository ชื่อ `islahiah-academic` → กด **Create repository**
3. กดลิงก์ **uploading an existing file** → แตกไฟล์ `islahiah-academic-deploy.zip` แล้วลากไฟล์ข้างในทั้งหมดวางลงไป → กด **Commit changes**

### ขั้นที่ 3: กด Deploy บน Render (ฟรี)
1. ไปที่ https://render.com แล้วเข้าสู่ระบบด้วยบัญชี GitHub
2. กด **New +** → เลือก **Blueprint** → เลือก Repository `islahiah-academic`
3. วางลิงก์ Apps Script (`/exec`) จากขั้นที่ 1 ลงในช่อง **`GOOGLE_SHEET_DB_URL`**
4. กด **Apply** รอ 2–3 นาที จะได้เว็บจริง **`https://islahiah-academic.onrender.com`** ที่บันทึกและกู้คืนข้อมูลจาก Google Sheet อัตโนมัติ 100%!
