package io.github.lieen111.suisui

import android.app.Activity
import android.app.AppOpsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings

/**
 * 1.25: phone-maker settings pages. Users found "打开权限页" landed on a page without 锁屏显示 (HyperOS
 * "特殊应用权限"), so each brand now gets the page that actually holds the switches, tried in order,
 * falling back to the app's own settings page. Pages are private to each maker and change between versions,
 * which is why every entry is only a try.
 */
object BrandPages {
    private val brand get() = (Build.MANUFACTURER ?: "").lowercase()

    private fun comp(pkg: String, cls: String) = Intent().setComponent(ComponentName(pkg, cls))

    /** 锁屏显示 / 后台弹出界面 */
    fun openLockPermissions(a: Activity) {
        val pkg = a.packageName
        val tries = when {
            brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco") -> listOf(
                comp("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity").putExtra("extra_pkgname", pkg),
                comp("com.miui.securitycenter", "com.miui.permcenter.permissions.AppPermissionsEditorActivity").putExtra("extra_pkgname", pkg),
                Intent("miui.intent.action.APP_PERM_EDITOR").putExtra("extra_pkgname", pkg)
            )
            brand.contains("vivo") || brand.contains("iqoo") -> listOf(
                comp("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.SoftPermissionDetailActivity").putExtra("packagename", pkg),
                comp("com.iqoo.secure", "com.iqoo.secure.safecenter.permission.SoftPermissionDetailActivity").putExtra("packagename", pkg)
            )
            brand.contains("oppo") || brand.contains("realme") || brand.contains("oneplus") -> listOf(
                comp("com.coloros.securitypermission", "com.coloros.securitypermission.permission.PermissionAppAllPermissionActivity").putExtra("packageName", pkg)
            )
            brand.contains("huawei") || brand.contains("honor") -> listOf(
                comp("com.huawei.systemmanager", "com.huawei.permissionmanager.ui.MainActivity"),
                // newer 荣耀 phones (MagicOS 7+) moved the phone manager to its own package
                comp("com.hihonor.systemmanager", "com.hihonor.permissionmanager.ui.MainActivity")
            )
            else -> emptyList()
        }
        open(a, tries)
    }

    /** 自启动 */
    fun openAutoStart(a: Activity) {
        val tries = when {
            brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco") -> listOf(
                comp("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")
            )
            brand.contains("vivo") || brand.contains("iqoo") -> listOf(
                comp("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
                comp("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager")
            )
            brand.contains("oppo") || brand.contains("realme") || brand.contains("oneplus") -> listOf(
                comp("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"),
                comp("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
                comp("com.oplus.battery", "com.oplus.startupapp.view.StartupAppListActivity")
            )
            brand.contains("huawei") || brand.contains("honor") -> listOf(
                comp("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
                comp("com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity")
            )
            else -> emptyList()
        }
        open(a, tries)
    }

    private fun open(a: Activity, tries: List<Intent>) {
        for (i in tries) if (runCatching { a.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess) return
        runCatching { a.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${a.packageName}"))) }
    }

    /**
     * MIUI/HyperOS keep 锁屏显示 (op 10020) and 后台弹出界面 (op 10021) as private app-ops. Returns true/false
     * when they can be read, or null on other phones / when the check is not available, so the guide can show
     * a tick instead of asking the user to guess.
     */
    /**
     * 1.27: vivo / iQOO keep 锁屏显示 and 后台弹出界面 in their permission manager's provider (currentstate 0 = allowed).
     * Returns null when this phone isn't vivo or the provider can't be read.
     */
    fun vivoState(ctx: Context, table: String): Boolean? {
        if (!(brand.contains("vivo") || brand.contains("iqoo"))) return null
        return runCatching {
            ctx.contentResolver.query(Uri.parse("content://com.vivo.permissionmanager.provider.permission/$table"), null, "pkgname = ?", arrayOf(ctx.packageName), null)?.use { c ->
                if (!c.moveToFirst()) return@use null
                val i = c.getColumnIndex("currentstate"); if (i < 0) null else c.getInt(i) == 0
            }
        }.getOrNull()
    }

    /** 锁屏显示 / 后台弹出界面, on the brands where they can be read; null elsewhere. */
    fun lockShow(ctx: Context): Boolean? = miuiOp(ctx, 10020) ?: vivoState(ctx, "control_locked_screen_action")
    fun bgStart(ctx: Context): Boolean? = miuiOp(ctx, 10021) ?: vivoState(ctx, "start_bg_activity")

    fun miuiOp(ctx: Context, op: Int): Boolean? {
        if (!(brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco"))) return null
        return runCatching {
            val ops = ctx.getSystemService(AppOpsManager::class.java)
            val m = AppOpsManager::class.java.getMethod("checkOpNoThrow", Int::class.javaPrimitiveType, Int::class.javaPrimitiveType, String::class.java)
            (m.invoke(ops, op, Process.myUid(), ctx.packageName) as Int) == AppOpsManager.MODE_ALLOWED
        }.getOrNull()
    }
}
