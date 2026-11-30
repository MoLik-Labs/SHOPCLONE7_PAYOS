<?php
/* Maintenance bypass is authorization, not a session flag. Revalidate every request. */
function orbit_maintenance_admin($db)
{
    $token = '';
    if (isset($_COOKIE['token'])) {
        $token = is_string($_COOKIE['token']) ? $_COOKIE['token'] : '';
    } elseif (isset($_SESSION['admin_login'], $_SESSION['login'])
        && is_string($_SESSION['admin_login']) && is_string($_SESSION['login'])
        && hash_equals($_SESSION['admin_login'], $_SESSION['login'])) {
        $token = $_SESSION['admin_login'];
    }
    // Current and legacy issued tokens are alphanumeric; bounds avoid unbounded DB input.
    if (!preg_match('/^[A-Za-z0-9]{16,255}$/D', $token)) {
        return false;
    }
    $user = $db->get_row("SELECT * FROM `users` WHERE `token` = '" . check_string($token) . "' AND `admin` != 0 AND `banned` = 0");
    if (!$user || (int) $user['admin'] <= 0 || (int) $user['banned'] !== 0) {
        return false;
    }
    $_SESSION['admin_login'] = $user['token'];
    return true;
}
