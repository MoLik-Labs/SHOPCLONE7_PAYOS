// Run the real front controller and admin guard with synthetic DB/views, without a database.
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const cache = resolve('.cache'); mkdirSync(cache, { recursive: true });
const fixture = mkdtempSync(join(cache, 'store-admin-'));
try {
  for (const dir of ['libs/database', 'models', 'views/admin', 'views/client', 'views/common', 'ajaxs/admin']) mkdirSync(join(fixture, dir), { recursive: true });
  for (const file of ['index.php', 'models/is_admin.php', 'libs/maintenance_access.php', 'ajaxs/admin/view.php']) copyFileSync(resolve(file), join(fixture, file));
  for (const file of ['config.php', 'libs/lang.php', 'libs/database/users.php']) writeFileSync(join(fixture, file), '<?php\n');
  writeFileSync(join(fixture, 'libs/helper.php'), `<?php
function check_path($s) { return is_string($s) ? preg_replace('/[^A-Za-z0-9_-]/','',basename($s)) : ''; }
function check_string($s) { return is_string($s) ? trim(htmlspecialchars(addslashes($s))) : ''; }
function BASE_URL($p='') { return '/'.$p; }
function redirect($p) { echo 'REDIRECT:'.$p; exit; }
function orbit_csrf_ok() { global $case; return strpos($case,'csrf-bad') === false; }
function orbit_is_https() { return false; }
function myip() { return '192.0.2.1'; }
function gettime() { return '2026-01-01 00:00:00'; }
function __($s) { return $s; }
`);
  writeFileSync(join(fixture,'libs/db.php'), `<?php
$case=$argv[1]; $admin=str_repeat('A',106); $customer=str_repeat('C',106); $banned=str_repeat('B',106);
$_GET=[]; $_COOKIE=[]; $_SESSION=[]; $_SERVER['REQUEST_METHOD']='GET';
if (strpos($case,'admin-')===0) { $_GET=['module'=>'admin','action'=>'home']; }
if ($case==='admin-guest-post') { $_SERVER['REQUEST_METHOD']='POST'; }
if ($case==='admin-partial') { $_GET['action']='header'; }
if ($case==='admin-login') { $_GET['action']='login'; }
if ($case==='admin-forgot') { $_GET['action']='forgot-password'; }
if ($case==='admin-customer') { $_COOKIE['token']=$customer; $_SESSION['login']=$customer; }
if ($case==='admin-cookie' || $case==='admin-csrf-bad' || $case==='admin-csrf-good' || $case==='ajax-admin') { $_COOKIE['token']=$admin; $_SESSION['login']=$admin; }
if ($case==='admin-csrf-bad' || $case==='admin-csrf-good') { $_SERVER['REQUEST_METHOD']='POST'; }
if ($case==='admin-demoted') { $_SESSION['admin_login']=$customer; $_SESSION['login']=$customer; }
if ($case==='ajax-customer') { $_COOKIE['token']=$customer; $_SESSION['login']=$customer; }
if ($case==='ajax-banned') { $_COOKIE['token']=$banned; $_SESSION['login']=$banned; }
if ($case==='admin-banned') { $_COOKIE['token']=$banned; $_SESSION['login']=$banned; }
if ($case==='admin-invalid-cookie') { $_COOKIE['token']=array('bad'); }
if ($case==='admin-stale-session') { $_SESSION['admin_login']=$admin; $_SESSION['login']=$customer; }
if ($case==='maintenance-admin') { $_COOKIE['token']=$admin; }
if ($case==='maintenance-banned') { $_COOKIE['token']=$banned; }
if ($case==='maintenance-demoted') { $_SESSION['admin_login']=$customer; $_SESSION['login']=$customer; }
if ($case==='maintenance-session-banned') { $_SESSION['admin_login']=$banned; $_SESSION['login']=$banned; }
if ($case==='maintenance-customer') { $_SESSION['admin_login']=$customer; $_SESSION['login']=$customer; }
if ($case==='maintenance-mismatch') { $_SESSION['admin_login']=$admin; $_SESSION['login']=$customer; }
if ($case==='maintenance-session') { $_SESSION['admin_login']=$admin; $_SESSION['login']=$admin; }
class DB {
 public function site($key) { global $case; if($key==='status') return strpos($case,'maintenance-')===0 ? '0' : '1'; if($key==='home_page') return 'login'; return '0'; }
 public function get_row($sql) { global $admin,$customer,$banned;
   foreach ([[$admin,2,0],[$customer,0,0],[$banned,2,1]] as $v) {
     if (strpos($sql, "'".$v[0]."'") === false) continue;
     if ((strpos($sql, '\`admin\` != 0')!==false || strpos($sql,'\`admin\` > 0')!==false) && $v[1]<=0) return false;
     if (strpos($sql,'\`banned\` = 0')!==false && $v[2]!==0) return false;
     return ['id'=>1,'token'=>$v[0],'admin'=>$v[1],'banned'=>$v[2],'money'=>100,'time_session'=>time()];
   } return false;
 }
 public function update($a,$b,$c) { return true; }
 public function insert($a,$b) { return true; }
 public function cong($a,$b,$c,$d) { return true; }
 public function remove($a,$b) { return true; }
}
`);
  for (const [file, text] of [['views/client/home.php','SHOP_VIEW'], ['views/client/login.php','LOGIN_VIEW'], ['views/admin/login.php','ADMIN_LOGIN_VIEW'], ['views/admin/forgot-password.php','ADMIN_FORGOT_VIEW'], ['views/common/maintenance.php','MAINTENANCE_VIEW'], ['views/common/404.php','NOT_FOUND']]) writeFileSync(join(fixture, file), `<?php echo '${text}';`);
  // Deliberately unguarded: the front controller must protect newly added views too.
  writeFileSync(join(fixture, 'views/admin/home.php'), `<?php echo 'ADMIN_VIEW';`);
  const cases = [
    ['default','SHOP_VIEW'], ['maintenance-admin','SHOP_VIEW'], ['maintenance-session','SHOP_VIEW'],
    ['maintenance-banned','MAINTENANCE_VIEW'], ['maintenance-demoted','MAINTENANCE_VIEW'], ['maintenance-session-banned','MAINTENANCE_VIEW'], ['maintenance-customer','MAINTENANCE_VIEW'], ['maintenance-mismatch','MAINTENANCE_VIEW'],
    ['admin-guest','REDIRECT:/client/login'], ['admin-guest-post','REDIRECT:/client/login'], ['admin-customer','REDIRECT:/client/login'],
    ['admin-cookie','ADMIN_VIEW'], ['admin-csrf-good','ADMIN_VIEW'], ['admin-csrf-bad','<!doctype html>'], ['admin-demoted','REDIRECT:/client/login'], ['admin-banned','REDIRECT:/common/banned'], ['admin-invalid-cookie','REDIRECT:/client/login'],
    ['admin-stale-session','REDIRECT:/client/login'], ['admin-login','REDIRECT:/client/login'], ['admin-forgot','REDIRECT:/client/forgot-password'], ['admin-partial','NOT_FOUND'],
    ['ajax-guest','REDIRECT:/client/login'], ['ajax-customer','REDIRECT:/client/login'], ['ajax-banned','REDIRECT:/common/banned'], ['ajax-admin','{\"status\":\"error\"'],
  ];
  let failed=0;
  for (const [scenario, expected] of cases) {
    const r=spawnSync(process.execPath, [resolve('tools/dev/phpcl.mjs'),join(fixture,scenario.startsWith('ajax-') ? 'ajaxs/admin/view.php' : 'index.php'),scenario], {encoding:'utf8', timeout:30000});
    if (r.status!==0 || !r.stdout.trim().startsWith(expected) || r.stderr.trim()!=='') { ++failed; console.error(`FAIL ${scenario}: status=${r.status} out=${JSON.stringify(r.stdout)} err=${JSON.stringify(r.stderr)}`); }
    else console.log(`PASS ${scenario}`);
  }
  assert.equal(failed, 0, `${failed} admin/storefront cases failed`);
  console.log(`${cases.length} isolated front controller cases passed; no real DB.`);
} finally { rmSync(fixture,{recursive:true,force:true}); }
