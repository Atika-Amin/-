# shastho_shohay_full_workflow.py
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait, Select
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.chrome.service import Service
from selenium.common.exceptions import StaleElementReferenceException, ElementClickInterceptedException, TimeoutException
from selenium.webdriver.chrome.options import Options
from webdriver_manager.chrome import ChromeDriverManager
import time
import os

# ----------------- Chrome Options -----------------
chrome_options = Options()
chrome_options.add_argument("--disable-notifications")
chrome_options.add_experimental_option("prefs", {
    "profile.default_content_setting_values.geolocation": 2,
    "credentials_enable_service": False,
    "profile.password_manager_enabled": False
})

# ----------------- Setup Chrome Driver -----------------
service = Service(ChromeDriverManager().install())
driver = webdriver.Chrome(service=service, options=chrome_options)
driver.maximize_window()

# ----------------- Login -----------------
driver.get("http://localhost:4000/login")
time.sleep(2)

WebDriverWait(driver, 15).until(
    EC.presence_of_element_located((By.XPATH, "//input[@placeholder='ব্যবহারকারীর নাম অথবা ইমেইল']"))
).send_keys("jobbar@gmail.com")
time.sleep(1)

Select(WebDriverWait(driver, 10).until(EC.presence_of_element_located((By.TAG_NAME, "select"))))\
    .select_by_visible_text("Patient")
time.sleep(1)

WebDriverWait(driver, 15).until(
    EC.presence_of_element_located((By.XPATH, "//input[@placeholder='আপনার পাসওয়ার্ড দিন']"))
).send_keys("123456")
time.sleep(1)

WebDriverWait(driver, 15).until(
    EC.element_to_be_clickable((By.XPATH, "//button[contains(@class,'bg-[#155C7F]')]"))
).click()
time.sleep(3)

# ----------------- Click top AI উপসর্গ পরীক্ষা button -----------------
for attempt in range(5):
    try:
        ai_test_btn_top = WebDriverWait(driver, 10).until(
            EC.element_to_be_clickable(
                (By.XPATH, "//div[contains(@class,'flex') and contains(@class,'justify-center')]//button[contains(text(),'AI উপসর্গ পরীক্ষা')]")
            )
        )
        ai_test_btn_top.click()
        time.sleep(3)
        break
    except ElementClickInterceptedException:
        print("Popup blocking button, retrying...")
        time.sleep(1)

# ----------------- Enter Symptoms -----------------
symptom_text = "আমার প্রথমে নাভির চারপাশে ব্যথা হচ্ছিল, এখন ডান পাশের নিচের পেটে তীব্র ব্যথা হচ্ছে।"
for attempt in range(5):
    try:
        symptom_input = WebDriverWait(driver, 20).until(
            EC.presence_of_element_located((By.XPATH, '//*[@id="root"]/div/div/section/footer/div/textarea'))
        )
        symptom_input.clear()
        for ch in symptom_text:
            symptom_input.send_keys(ch)
            time.sleep(0.05)
        break
    except StaleElementReferenceException:
        print("Symptom input stale, retrying...")
        time.sleep(1)

# ----------------- Click বিশ্লেষণ করুন button -----------------
WebDriverWait(driver, 10).until(
    EC.element_to_be_clickable((By.XPATH, '//*[@id="root"]/div/div/section/footer/div/button'))
).click()
time.sleep(3)

# ----------------- Wait for AI suggestions properly -----------------
import time

ai_messages = []
ai_container_xpath = "//*[@id='root']/div/div/section/main/div[3]/div"

max_wait = 20  # maximum total wait in seconds
poll_interval = 1  # check every 1 second
elapsed = 0

while elapsed < max_wait:
    try:
        ai_container = driver.find_element(By.XPATH, ai_container_xpath)
        ai_messages = [msg for msg in ai_container.find_elements(By.XPATH, ".//*") if msg.text.strip()]
        if ai_messages:  # if any message has text
            break
    except Exception:
        pass
    time.sleep(poll_interval)
    elapsed += poll_interval

if not ai_messages:
    print("No AI suggestions found within 20 seconds.")
else:
    print("AI Suggestions:")
    for msg in ai_messages:
        print("-", msg.text)
        time.sleep(1)  # slower printing for demo

# ----------------- Click Dashboard button -----------------
WebDriverWait(driver, 10).until(
    EC.element_to_be_clickable((By.XPATH, '//*[@id="root"]/div/header/div[2]/button[1]'))
).click()
time.sleep(3)

# ----------------- Click Prescription section -----------------
WebDriverWait(driver, 10).until(
    EC.element_to_be_clickable((By.XPATH, '//*[@id="root"]/div/main/section[4]/div[2]/div[2]/label'))
).click()
time.sleep(3)

# ----------------- Upload Image -----------------
upload_input = WebDriverWait(driver, 10).until(
    EC.presence_of_element_located(
        (By.XPATH, '//*[@id="root"]/div/main/section[4]/div[2]/div[2]//input[@type="file"]')
    )
)
image_path = os.path.abspath("image.png")
upload_input.send_keys(image_path)
time.sleep(3)

# ----------------- Click Submit Prescription button -----------------
WebDriverWait(driver, 10).until(
    EC.element_to_be_clickable((By.XPATH, '//*[@id="root"]/div/main/section[4]/div[2]/div[2]/button'))
).click()
time.sleep(5)

# ----------------- Close Driver -----------------
driver.quit()